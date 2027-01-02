import { randomUUID } from 'node:crypto';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesConfiguratie, leesInkomenConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { alsBrpPersoon } from '../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../personen/adapters/testinwoners.js';
import type { Brp } from '../personen/application/brp.js';
import { type Gezagsbron, GezagsbronNietBereikbaar } from '../personen/application/gezagsbron.js';
import type { Inwoner } from '../personen/application/inwoner.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { RaadplegingenBekijken } from './application/raadplegingen-bekijken.js';
import { vrijeTestnummers } from '../testhulp/bsn.testhulp.js';
import { zetInkomensteam, zetVermogensgrens } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import { PortaalOpslag } from '../wmo-melding/adapters/database/portaal-opslag.js';
import { RaadplegingenOpslag } from '../wmo-melding/adapters/database/raadplegingen-opslag.js';
import { WmoRaadplegingen } from '../wmo-melding/application/wmo-raadplegingen.js';
import { InkomensOpslag } from '../inkomen/adapters/database/inkomens-opslag.js';
import { BijstandAanvragen } from '../inkomen/application/bijstand-aanvragen.js';
import { EigenBijstandsaanvragen } from '../inkomen/application/eigen-bijstandsaanvragen.js';
import { Inkomensraadplegingen } from '../inkomen/application/inkomensraadplegingen.js';
import { centen } from '../inkomen/domain/centen.js';
import { JeugdOpslag } from '../jeugd/adapters/database/jeugd-opslag.js';
import { HmacKindsleutels } from '../jeugd/adapters/kindsleutel.js';
import { Jeugdraadplegingen } from '../jeugd/application/jeugdraadplegingen.js';
import { KinderenToetsen } from '../jeugd/application/kinderen-toetsen.js';
import { KinderenTonen } from '../jeugd/application/kinderen-tonen.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';

// V-I36: "Wie zag mijn gegevens" met de regels van bijzondere bijstand op een echte database (R-024 van wmo-melding en R-072 van inkomen; ADR-0036 en
// ADR-0050), met de app-rol voor de Wmo en inkomen_<gemeente> voor Inkomen. Dat elke soort auditregel van Inkomen wordt gevonden, controleren
// inkomenswerk.integratie.test.ts en betaler.integratie.test.ts na elke test. V-J26: hetzelfde voor jeugdhulp (R-037 en R-039 van jeugd; ADR-0043); daar
// controleren jeugdwerk.integratie.test.ts en jeugdverzending.integratie.test.ts elke soort regel. Een eigen inwoner per test (LES-0011).
const NU = '2027-02-08T09:15:00.000Z';
let app: GemeenteDatabases;
let inkomen: GemeenteDatabases;
let beheer: Kysely<Schema>;
let bekijken: RaadplegingenBekijken;
let kinderen: KinderenTonen;
let aanvragen: BijstandAanvragen;
let eigen: EigenBijstandsaanvragen;
let vrij: string[];
let nora: Inwoner;
let persoon: string;
let aanvraag: string;

/** Wie volgens de gezagsbron het gezag heeft over het kind van de test, en of de bron antwoordt. */
let gezagsdragers: Inwoner['bsn'][] = [];
let kindBsn: Inwoner['bsn'] | undefined;
let bronZwijgt = false;
const gezag = async (kind: Inwoner['bsn']) => {
  if (bronZwijgt) throw new GezagsbronNietBereikbaar();
  return { kind, antwoord: 'gezamenlijk ouderlijk gezag', gezagsdragers, inOnderzoek: false } as const;
};
const gezagsbron: Gezagsbron = {
  naam: 'proef',
  gezagOver: async (_, kind) => gezag(kind),
  kinderenVan: async (_, ouder) =>
    kindBsn !== undefined && gezagsdragers.includes(ouder) ? [await gezag(kindBsn)] : [],
};

const gemeente = (naam: string): GemeenteId => parseGemeente(naam, ['vlietdorp', 'heuvelstad']);

beforeAll(async () => {
  beheer = beheerdatabase('vlietdorp');
  await zetInkomensteam(beheer);
  await zetVermogensgrens(beheer);
  app = new GemeenteDatabases(leesConfiguratie(process.env));
  inkomen = new GemeenteDatabases(leesInkomenConfiguratie(process.env));
  const opslag = new InkomensOpslag(inkomen);
  const jeugd = new JeugdOpslag(app);
  const brp: Brp = {
    bevraag: async (_, bsn) => ({
      ...alsBrpPersoon(TESTINWONERS.karolien),
      ...(bsn === kindBsn && { geboortedatum: '2019-05-01' }),
    }),
  };
  const toets = new KinderenToetsen(gezagsbron, brp, jeugd, randomUUID);
  kinderen = new KinderenTonen(
    toets,
    jeugd,
    new HmacKindsleutels('een synthetisch geheim van genoeg tekens'),
    () => NU,
  );
  bekijken = new RaadplegingenBekijken(
    new WmoRaadplegingen(new PortaalOpslag(app), new RaadplegingenOpslag(app)),
    new Inkomensraadplegingen(opslag),
    new Jeugdraadplegingen(toets, jeugd, () => NU),
  );
  aanvragen = new BijstandAanvragen(
    opslag,
    { bevraag: async () => alsBrpPersoon(TESTINWONERS.karolien) },
    () => NU,
    randomUUID,
  );
  eigen = new EigenBijstandsaanvragen(opslag, () => NU);
  // Ook vrij in Heuvelstad: daar mag bij deze inwoners niets staan, en een andere test kan hetzelfde nummer hebben gebruikt.
  const elders = beheerdatabase('heuvelstad');
  const personen = await Promise.all([beheer, elders].map((db) => db.selectFrom('persoon').select('bsn').execute()));
  await elders.destroy();
  const gebruikt = new Set(personen.flat().map((p) => p.bsn));
  vrij = vrijeTestnummers().filter((n) => !gebruikt.has(n));
});
afterAll(async () => {
  await Promise.all([app?.onModuleDestroy(), inkomen?.onModuleDestroy(), beheer?.destroy()]);
});

const nieuweInwoner = (): Inwoner => {
  const nummer = vrij.pop();
  if (nummer === undefined) throw new Error('Geen vrij testnummer meer');
  return { id: `sub-${randomUUID()}`, gemeente: gemeente('vlietdorp'), rollen: ['inwoner'], bsn: parseBsn(nummer) };
};
const vraagAan = async (inwoner: Inwoner) =>
  aanvragen.vraagAan(inwoner, {
    leefvorm: 'alleen',
    inkomensmaand: kalenderdatum('2027-01-01'),
    maandinkomen: centen(144_805),
    getoondeGrens: centen(826_500),
    vermogen: null,
    rekeningnummer: 'NL91ABNA0417164300',
    instemmingPortaal: true,
  });
const schrijf = (
  tijdstip: string,
  regel: Partial<Record<'actor' | 'actortype' | 'handeling' | 'objecttype' | 'object_id' | 'doel', string>>,
) =>
  beheer
    .insertInto('audit')
    .values({
      gemeente: 'vlietdorp',
      tijdstip: new Date(tijdstip),
      actor: 'u-ivo',
      actortype: 'medewerker',
      handeling: 'raadplegen',
      objecttype: 'inkomensaanvraag',
      object_id: aanvraag,
      doel: 'bijstand beoordelen',
      ...regel,
    })
    .execute();

beforeEach(async () => {
  nora = nieuweInwoner();
  ({ id: aanvraag } = await vraagAan(nora));
  ({ persoon } = await beheer
    .selectFrom('inkomensaanvraag')
    .select('persoon')
    .where('id', '=', aanvraag)
    .executeTakeFirstOrThrow());
});

describe('wie zag mijn gegevens, met bijzondere bijstand', () => {
  it('V-I36: per dag de rol, wat, het doel en de aanvraag; geen weigering, geen naam of nummer, en niets van wat Nora zelf deed', async () => {
    await eigen.inzien(nora, aanvraag);
    await schrijf('2027-02-09T09:00:00Z', { actor: 'u-tessa', handeling: 'toewijzen', doel: 'inkomen werk verdelen' });
    await schrijf('2027-02-10T09:00:00Z', {});
    await schrijf('2027-02-10T09:10:00Z', {});
    await schrijf('2027-02-10T09:20:00Z', { handeling: 'proefberekenen', objecttype: 'inkomensberekening' });
    await schrijf('2027-02-10T09:40:00Z', { actor: 'u-iris', handeling: 'raadplegen geweigerd' });
    // Rij 1 van de rekeningen: het nummer dat Nora zelf opgaf.
    await schrijf('2027-02-10T09:30:00Z', {
      objecttype: 'inkomensrekening',
      object_id: `${aanvraag}/1`,
      handeling: 'vastleggen',
    });

    const regels = (await bekijken.bekijk(nora)).filter((r) => r.bijstandsaanvraagdatum !== undefined);
    const vast = { meldingsdatum: null, bijstandsaanvraagdatum: '2027-02-08' };
    const beoordelen = 'een aanvraag voor bijzondere bijstand beoordelen';
    expect(regels).toEqual([
      { ...vast, datum: '2027-02-10', rol: 'inkomensconsulent', wat: 'vastgelegd', doel: beoordelen, aantal: 1 },
      { ...vast, datum: '2027-02-10', rol: 'inkomensconsulent', wat: 'bekeken', doel: beoordelen, aantal: 3 },
      {
        ...vast,
        datum: '2027-02-09',
        rol: 'inkomensteamleider',
        wat: 'vastgelegd',
        doel: 'een aanvraag voor bijzondere bijstand aan een consulent toewijzen, zonder de inhoud',
        aantal: 1,
      },
    ]);
    expect(JSON.stringify(regels)).not.toMatch(/u-ivo|u-tessa|u-iris|NL91|T09/);
    expect(JSON.stringify(regels)).not.toContain(aanvraag);
  });

  it('V-I36: één auditregel van de Wmo en één van Inkomen; alleen Inkomen ziet de tweede', async () => {
    await bekijken.bekijk(nora);
    const regels = await beheer
      .selectFrom('audit')
      .select(['objecttype', 'doel', 'actor'])
      .where('object_id', '=', persoon)
      .where('objecttype', 'in', ['raadplegingen', 'inkomensraadplegingen'])
      .orderBy('id')
      .execute();
    expect(regels).toEqual([
      { objecttype: 'raadplegingen', doel: 'eigen zaak volgen', actor: persoon },
      { objecttype: 'inkomensraadplegingen', doel: 'bijstand zaak volgen', actor: persoon },
    ]);
    // De andere rollen lezen de audit niet of maar deels: migratie-0086.integratie.test.ts.
    for (const rol of ['app', 'inkomen'] as const) {
      const ziet = await beheer.transaction().execute(async (trx) => {
        await sql`set local role ${sql.id(`${rol}_vlietdorp`)}`.execute(trx); // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste rolnaam uit deze test
        return trx
          .selectFrom('audit')
          .select('objecttype')
          .where('object_id', '=', persoon)
          .where('objecttype', '=', 'inkomensraadplegingen')
          .execute();
      });
      expect(ziet, rol).toHaveLength(rol === 'inkomen' ? 1 : 0);
    }
  });

  it('V-I36: wie geen bijstand aanvroeg, krijgt geen auditregel van Inkomen', async () => {
    const wim = nieuweInwoner();
    const id = `wim-${randomUUID()}`;
    // Dezelfde herkomst als Nora; die zegt hier niets.
    await sql`insert into persoon (id, bsn, bsn_herkomst, voornamen, achternaam, geboortedatum, gegevens_herkomst)
      select ${id}, ${wim.bsn}, bsn_herkomst, 'Wim', 'Synthetisch', '1980-01-01', gegevens_herkomst
      from persoon where id = ${persoon}`.execute(beheer);
    expect(await bekijken.bekijk(wim)).toEqual([]);
    const regels = await beheer.selectFrom('audit').select('objecttype').where('object_id', '=', id).execute();
    expect(regels.map((r) => r.objecttype)).toEqual(['raadplegingen']);
  });

  it('een ander, en dezelfde persoon in een andere gemeente, zien niets van deze aanvraag (security.md)', async () => {
    await schrijf('2027-02-10T09:00:00Z', {});
    const ander = nieuweInwoner();
    await vraagAan(ander);
    expect((await bekijken.bekijk(ander)).filter((r) => r.rol === 'inkomensconsulent')).toEqual([]);
    expect(await bekijken.bekijk({ ...nora, gemeente: gemeente('heuvelstad') })).toEqual([]);
  });
});

describe('wie zag mijn gegevens, met jeugdhulp voor een kind (V-J26)', () => {
  let run: string;
  let olga: Inwoner;
  let kai: Inwoner;
  beforeEach(async () => {
    run = randomUUID().slice(0, 8);
    olga = nieuweInwoner();
    kai = nieuweInwoner();
    gezagsdragers = [olga.bsn];
    kindBsn = kai.bsn;
    bronZwijgt = false;
    await beheer
      .transaction()
      .execute((trx) => zetJeugdaanvraagKlaar(trx, run, { bsnKind: kai.bsn, bsnOuder: olga.bsn }));
    const jeugd = { objecttype: 'jeugdaanvraag', object_id: `JA-${run}`, doel: 'jeugdhulp beoordelen' };
    await schrijf('2027-02-09T09:00:00Z', {
      ...jeugd,
      actor: 'u-joost',
      handeling: 'toewijzen',
      doel: 'jeugd werk verdelen',
    });
    await schrijf('2027-02-10T09:00:00Z', jeugd);
    await schrijf('2027-02-10T09:10:00Z', jeugd);
    await schrijf('2027-02-10T09:20:00Z', { ...jeugd, objecttype: 'jeugdbeoordeling', handeling: 'vastleggen' });
    await schrijf('2027-02-10T09:30:00Z', { ...jeugd, actor: 'u-jelle', handeling: 'raadplegen geweigerd' });
  });
  /** De auditregels van Jeugd en de vaststellingen die het bekijken zelf achterliet. */
  const spoor = async () => ({
    audit: await beheer
      .selectFrom('audit')
      .select(['handeling', 'doel', 'actor', 'namens'])
      .where('objecttype', '=', 'jeugdraadplegingen')
      .where('object_id', '=', `ouder-${run}`)
      .orderBy('id')
      .execute(),
    toetsen: await beheer
      .selectFrom('jeugdbevoegdheid')
      .select(['handeling', 'uitkomst', 'aanvraag'])
      .where('ouder', '=', `ouder-${run}`)
      .execute(),
  });

  it('V-J26: Olga ziet per dag de rol, wat, het doel, de voornaam en de dag van de aanvraag', async () => {
    const regels = await bekijken.bekijk(olga);
    const vast = { meldingsdatum: null, jeugdaanvraagdatum: '2027-02-08', voornaam: 'Kai' };
    const beoordelen = 'een aanvraag voor jeugdhulp beoordelen';
    expect(regels).toEqual([
      { ...vast, datum: '2027-02-10', rol: 'jeugdconsulent', wat: 'vastgelegd', doel: beoordelen, aantal: 1 },
      { ...vast, datum: '2027-02-10', rol: 'jeugdconsulent', wat: 'bekeken', doel: beoordelen, aantal: 2 },
      {
        ...vast,
        datum: '2027-02-09',
        rol: 'jeugdteamleider',
        wat: 'vastgelegd',
        doel: 'een aanvraag voor jeugdhulp aan een consulent toewijzen, zonder de inhoud',
        aantal: 1,
      },
    ]);
    expect(JSON.stringify(regels)).not.toMatch(/u-ivo|u-joost|JA-|T09/);
    expect(await spoor()).toEqual({
      audit: [{ handeling: 'raadplegen', doel: 'jeugd zaak volgen', actor: `ouder-${run}`, namens: `kind-${run}` }],
      toetsen: [{ handeling: 'raadplegen', uitkomst: 'bevoegd', aanvraag: null }],
    });
  });

  it('V-J26: is het gezag weg of zwijgt de bron, dan is het deel van Jeugd weg en de rest niet', async () => {
    await vraagAan(olga);
    await schrijf('2027-02-11T09:00:00Z', {
      object_id: (
        await beheer
          .selectFrom('inkomensaanvraag')
          .select('id')
          .where('persoon', '=', `ouder-${run}`)
          .executeTakeFirstOrThrow()
      ).id,
    });
    const rollen = async () => (await bekijken.bekijk(olga)).map((r) => r.rol).filter((rol) => rol !== 'automatisch');
    expect(new Set(await rollen())).toEqual(new Set(['inkomensconsulent', 'jeugdconsulent', 'jeugdteamleider']));
    bronZwijgt = true;
    expect(await rollen()).toEqual(['inkomensconsulent']);
    bronZwijgt = false;
    gezagsdragers = [];
    expect(await rollen()).toEqual(['inkomensconsulent']);
    const { audit, toetsen } = await spoor();
    expect(audit.map((r) => r.handeling)).toEqual(['raadplegen', 'raadplegen geweigerd', 'raadplegen geweigerd']);
    expect(toetsen.map((t) => t.uitkomst).sort()).toEqual(['bevoegd', 'bron niet bereikbaar', 'niet bevoegd']);
  });

  it('V-J26: de andere ouder met gezag ziet niets, en wie in een andere gemeente inlogt ook niet', async () => {
    const pim = nieuweInwoner();
    await vraagAan(pim);
    gezagsdragers = [olga.bsn, pim.bsn];
    const vanJeugd = async (wie: Inwoner) =>
      (await bekijken.bekijk(wie)).filter((r) => r.jeugdaanvraagdatum !== undefined);
    expect(await vanJeugd(olga)).toHaveLength(3);
    expect(await vanJeugd(pim)).toEqual([]);
    expect(await bekijken.bekijk({ ...olga, gemeente: gemeente('heuvelstad') })).toEqual([]);
  });

  it('V-J26: logt het kind zelf in, dan ziet het niet dat een ouder keek of dat er een aanvraag is', async () => {
    expect(await kinderen.toon(olga)).toHaveLength(1);
    const overKai = await beheer
      .selectFrom('audit')
      .select(['handeling', 'actor'])
      .where('objecttype', '=', 'persoon')
      .where('object_id', '=', `kind-${run}`)
      .execute();
    expect(overKai).toEqual([{ handeling: 'raadplegen', actor: `ouder-${run}` }]);
    expect(await bekijken.bekijk(kai)).toEqual([]);
  });
});
