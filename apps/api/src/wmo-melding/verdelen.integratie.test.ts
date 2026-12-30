import { randomUUID } from 'node:crypto';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { VerdeelOpslag } from './adapters/database/verdeel-opslag.js';
import { MeldingHerverdelen } from './application/melding-herverdelen.js';
import { MeldingVerdelen } from './application/melding-verdelen.js';
import type { Onverdeeld } from './application/onverdeeld-verdelen.js';

// Verdelen tegen de echte database (job omgeving; R-009, ADR-0027). Teams, verdeelregels en
// afwezigheid zet de beheerrol klaar, want de app-rol mag ze alleen lezen. Het verdelen zelf draait
// als app-rol, zoals de API. Een achtervoegsel per run houdt de test herhaalbaar.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;
const PEILMOMENT = '2026-11-16T09:00:00.000Z';

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);

let databases: GemeenteDatabases;
let beheerder: Kysely<Schema>;

beforeAll(async () => {
  databases = new GemeenteDatabases(configuratie);
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp);
  if (!verbinding) throw new Error('Geen verbinding voor vlietdorp');
  beheerder = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp,
  );

  await beheerder
    .insertInto('team')
    .values([
      { id: id('een'), naam: 'Team met één consulent' },
      { id: id('caseload'), naam: 'Team op caseload' },
    ])
    .execute();
  await beheerder
    .insertInto('teamlid')
    .values([
      { team: id('een'), medewerker: id('TL'), rol: 'teamleider' },
      { team: id('een'), medewerker: id('C-15'), rol: 'consulent' },
      { team: id('caseload'), medewerker: id('C-10'), rol: 'consulent' },
      { team: id('caseload'), medewerker: id('C-15'), rol: 'consulent' },
      { team: id('caseload'), medewerker: id('C-20'), rol: 'consulent' },
    ])
    .execute();
  // Alleen wie ooit inlogde, doet mee (AUD-018). `C-10` niet: op caseload zou die bij een gelijke stand anders winnen.
  await beheerder
    .insertInto('ooit_ingelogd')
    .values([{ medewerker: id('C-15') }, { medewerker: id('C-20') }])
    .execute();
  await beheerder
    .insertInto('verdeelregel')
    .values([
      { id: id('VR-W'), versie: 1, team: id('een'), soort: 'geen' },
      { id: id('VR-W'), versie: 2, team: id('een'), soort: 'caseload' },
      { id: id('VR-C'), versie: 1, team: id('caseload'), soort: 'caseload' },
    ])
    .execute();
  await beheerder
    .insertInto('melding')
    .values(
      ['W-1', 'C-1', 'C-2'].map((m) => ({
        id: id(m),
        meldingsdatum: '2026-11-02',
        team: id(m.startsWith('W') ? 'een' : 'caseload'),
        toegewezen_aan: null,
      })),
    )
    .execute();
});

afterAll(async () => {
  await beheerder?.destroy();
  await databases?.onModuleDestroy();
});

const verdelen = () => new MeldingVerdelen(new VerdeelOpslag(databases), () => PEILMOMENT);
const auditVan = (melding: string) =>
  databases
    .voor(vlietdorp)
    .selectFrom('audit')
    .select(['actor', 'actortype', 'handeling', 'objecttype', 'doel'])
    .where('object_id', '=', melding)
    .execute();

describe('verdelen in de database (R-009, ADR-0027)', () => {
  it('met de hoogste versie van de regel: toegewezen, met geschiedenis en één auditregel van de systeemactor', async () => {
    await verdelen().verdeel(vlietdorp, id('W-1'));

    const melding = await databases
      .voor(vlietdorp)
      .selectFrom('melding')
      .select(['toegewezen_aan', 'status', 'meldingsdatum'])
      .where('id', '=', id('W-1'))
      .executeTakeFirstOrThrow();
    expect(melding).toEqual({ toegewezen_aan: id('C-15'), status: 'nieuw', meldingsdatum: '2026-11-02' });
    const geschiedenis = await databases
      .voor(vlietdorp)
      .selectFrom('toewijzing')
      .select([
        'consulent',
        'soort',
        'verdeelregel',
        'verdeelregel_versie',
        'geen_consulent_reden',
        'actor',
        'tijdstip',
      ])
      .where('melding', '=', id('W-1'))
      .execute();
    expect(geschiedenis).toEqual([
      {
        consulent: id('C-15'),
        soort: 'verdeelregel',
        verdeelregel: id('VR-W'),
        verdeelregel_versie: 2,
        geen_consulent_reden: null,
        actor: 'verdelen',
        tijdstip: new Date(PEILMOMENT),
      },
    ]);
    expect(await auditVan(id('W-1'))).toEqual([
      { actor: 'verdelen', actortype: 'systeem', handeling: 'toewijzen', objecttype: 'melding', doel: 'werk verdelen' },
    ]);
  });

  it('niemand beschikbaar: geen consulent, een signaal zonder inhoud, toewijzen zonder consulent', async () => {
    const team = id('leeg');
    await beheerder.insertInto('team').values({ id: team, naam: 'Team zonder consulent' }).execute();
    await beheerder
      .insertInto('verdeelregel')
      .values({ id: id('VR-L'), versie: 1, team, soort: 'caseload' })
      .execute();
    await beheerder
      .insertInto('melding')
      .values({ id: id('W-2'), meldingsdatum: '2026-11-02', team, wijkuitkomst: 'geen adres' })
      .execute();
    await verdelen().verdeel(vlietdorp, id('W-2'));

    const signalen = await databases
      .voor(vlietdorp)
      .selectFrom('signaal')
      .selectAll()
      .where('melding', '=', id('W-2'))
      .execute();
    expect(signalen).toMatchObject([{ melding: id('W-2'), team, reden: 'niemand beschikbaar' }]);
    expect(Object.keys(signalen[0] ?? {}).sort()).toEqual(['id', 'melding', 'reden', 'team', 'tijdstip']);
    expect((await auditVan(id('W-2'))).map((r) => r.handeling)).toEqual(['toewijzen zonder consulent']);
  });

  it('gelijktijdig op caseload: de lock op het team voorkomt dat beide naar dezelfde consulent gaan', async () => {
    await Promise.all([verdelen().verdeel(vlietdorp, id('C-1')), verdelen().verdeel(vlietdorp, id('C-2'))]);

    const toegewezen = await databases
      .voor(vlietdorp)
      .selectFrom('melding')
      .select('toegewezen_aan')
      .where('id', 'in', [id('C-1'), id('C-2')])
      .execute();
    expect(toegewezen.map((m) => m.toegewezen_aan).sort()).toEqual([id('C-15'), id('C-20')]);
  });

  it('onverdeeld is alleen: nieuw, lang genoeg geleden ontvangen, zonder consulent, zonder geschiedenis en met een verdeelregel (AUD-045)', async () => {
    // In een verre toekomst: de ronde van een draaiende API raakt deze meldingen niet aan.
    const rij = (naam: string, deel: object = {}) => ({
      id: id(naam),
      meldingsdatum: '2098-11-17',
      team: id('een'),
      wijkuitkomst: 'geen adres',
      toegewezen_aan: null as string | null,
      ontvangen_op: '2098-11-17T08:50:00Z' as string | null,
      ...deel,
    });
    await beheerder
      .insertInto('team')
      .values({ id: id('zonder-regel'), naam: 'Team zonder verdeelregel' })
      .execute();
    await beheerder
      .insertInto('melding')
      .values([
        rij('O-2'),
        rij('O-1', { ontvangen_op: '2098-11-17T08:40:00Z' }),
        rij('O-pas', { ontvangen_op: '2098-11-17T08:55:00Z' }),
        rij('O-zonder-tijdstip', { ontvangen_op: null }),
        rij('O-toegewezen', { toegewezen_aan: id('C-15') }),
        rij('O-afgerond', { status: 'afgerond' }),
        rij('O-geen-regel', { team: id('zonder-regel') }),
        rij('O-besloten'),
      ])
      .execute();
    await verdelen().verdeel(vlietdorp, id('O-besloten'));
    const lezer = new VerdeelOpslag(databases);
    const zoek = (hoogstens: number, na?: Onverdeeld) =>
      lezer.onverdeeld(vlietdorp, '2098-11-17T08:55:00.000Z', kalenderdatum('2098-11-17'), hoogstens, na);
    const vanDezeRun = async (na?: Onverdeeld) =>
      (await zoek(1000, na)).map((m) => m.id).filter((m) => m.endsWith(`-${run}`));

    expect(await vanDezeRun()).toEqual([id('O-1'), id('O-2')]);
    // Verder na een melding: ook bij hetzelfde tijdstip, en hoogstens zoveel als gevraagd.
    const ontvangenOp = '2098-11-17T08:40:00.000Z';
    expect(await zoek(1000)).toContainEqual({ id: id('O-1'), ontvangenOp });
    expect(await vanDezeRun({ id: id('O-1'), ontvangenOp })).toEqual([id('O-2')]);
    expect(await vanDezeRun({ id: id('O-0'), ontvangenOp })).toEqual([id('O-1'), id('O-2')]);
    expect(await zoek(1)).toHaveLength(1);

    // Twee processen tegelijk: de lock op het team laat er één beslissen, dus één toewijzing en één auditregel.
    const uitkomsten = await Promise.all([1, 2].map(() => verdelen().verdeel(vlietdorp, id('O-1'))));
    expect(uitkomsten.map((u) => u.uitkomst).sort()).toEqual(['al toegewezen', 'verdeeld']);
    expect(await auditVan(id('O-1'))).toHaveLength(1);
    expect(await vanDezeRun()).toEqual([id('O-2')]);
  });

  it('na een herstel ligt een melding bij niemand, terwijl de geschiedenis een consulent noemt: toewijzen kan zonder reden (AUD-067)', async () => {
    // Zoals `herstel-toegang.ts` haar achterlaat: wie haar na de back-up kreeg, is niet meer bekend.
    await beheerder
      .insertInto('melding')
      .values({ id: id('H-1'), meldingsdatum: '2026-11-02', team: id('een'), toegewezen_aan: null })
      .execute();
    await beheerder
      .insertInto('toewijzing')
      .values({
        melding: id('H-1'),
        soort: 'herverdelen',
        consulent: id('C-20'),
        actor: id('TL'),
        reden: 'afwezig',
        tijdstip: '2026-11-03T09:00:00Z',
      })
      .execute();
    const teamleider = { id: id('TL'), gemeente: vlietdorp, rollen: ['teamleider'] };
    const herverdelen = new MeldingHerverdelen(new VerdeelOpslag(databases), () => new Date().toISOString());

    expect(await herverdelen.herverdeel(teamleider, id('H-1'), { van: null, naar: id('C-15') })).toEqual({
      melding: id('H-1'),
      consulent: id('C-15'),
    });
    expect(await auditVan(id('H-1'))).toMatchObject([{ handeling: 'herverdelen' }]);
  });

  it('een team dat stopte met zijn regel (soort geen) verdeelt niet, en krijgt geen tweede ronde (AUD-097)', async () => {
    const team = id('gestopt');
    await beheerder.insertInto('team').values({ id: team, naam: 'Team gestopt' }).execute();
    await beheerder
      .insertInto('verdeelregel')
      .values([
        { id: id('VR-S'), versie: 1, team, soort: 'caseload' },
        { id: id('VR-S'), versie: 2, team, soort: 'geen' },
      ])
      .execute();
    await beheerder
      .insertInto('melding')
      .values({ id: id('S-1'), meldingsdatum: '2098-11-17', team, ontvangen_op: '2098-11-17T08:40:00Z' })
      .execute();
    expect(await verdelen().verdeel(vlietdorp, id('S-1'))).toEqual({
      melding: id('S-1'),
      uitkomst: 'geen verdeelregel',
    });
    const lezer = new VerdeelOpslag(databases);
    const onverdeeld = async (dag = '2098-11-17') =>
      (await lezer.onverdeeld(vlietdorp, '2098-11-17T08:55:00.000Z', kalenderdatum(dag), 1000)).map((m) => m.id);
    expect(await onverdeeld()).not.toContain(id('S-1'));

    // Begint het team weer, met een nieuwe versie, dan doet de melding weer mee.
    await beheerder
      .insertInto('verdeelregel')
      .values({ id: id('VR-S'), versie: 3, team, soort: 'caseload' })
      .execute();
    expect(await onverdeeld()).toContain(id('S-1'));

    // Stopt het later weer, dan geldt dat pas op de ingangsdag (R-076).
    await beheerder
      .insertInto('verdeelregel')
      .values({ id: id('VR-S'), versie: 4, team, soort: 'geen', geldt_van: '2098-11-18' })
      .execute();
    expect(await onverdeeld()).toContain(id('S-1'));
    expect(await onverdeeld('2098-11-18')).not.toContain(id('S-1'));
    const op = (tijdstip: string) => new MeldingVerdelen(new VerdeelOpslag(databases), () => tijdstip);
    expect((await op('2098-11-18T09:00:00.000Z').verdeel(vlietdorp, id('S-1'))).uitkomst).toBe('geen verdeelregel');
    // Dit team heeft geen consulenten: de regel van versie 3 werkt, en vindt niemand.
    expect(await op('2098-11-17T09:00:00.000Z').verdeel(vlietdorp, id('S-1'))).toMatchObject({
      uitkomst: 'verdeeld',
      beslissing: { verdeelregel: { versie: 3 }, uitkomst: { reden: 'niemand beschikbaar' } },
    });
  });

  it('opnieuw verdelen van een toegewezen melding verandert niets en schrijft geen auditregel', async () => {
    expect(await verdelen().verdeel(vlietdorp, id('W-1'))).toEqual({ melding: id('W-1'), uitkomst: 'al toegewezen' });
    expect(await auditVan(id('W-1'))).toHaveLength(1);
  });
});
