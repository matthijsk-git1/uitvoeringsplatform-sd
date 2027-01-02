import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie, leesKennisgeverConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { KennisgevingOpslag } from '../wmo-melding/adapters/database/kennisgeving-opslag.js';
import { MeldingOpslag } from '../wmo-melding/adapters/database/melding-opslag.js';
import { wmoOpenWerk } from '../wmo-melding/adapters/database/open-werk.js';
import { PortaalOpslag } from '../wmo-melding/adapters/database/portaal-opslag.js';
import { StappenOpslag } from '../wmo-melding/adapters/database/stappen-opslag.js';
import { MeldingBezet } from '../bezet/melding-bezet.js';
import type { Zaakmomenten } from '../wmo-melding/application/stappen-bekijken.js';
import { toonstatus } from '../wmo-melding/domain/status.js';
import { aangebodenAanvragen } from './adapters/database/aangeboden-lezen.js';
import { AanvraagOpslag } from './adapters/database/aanvraag-opslag.js';
import { AanvraagRegistreren } from './application/aanvraag-registreren.js';
import { Besluiten } from './application/besluiten.js';
import { ZaakDoorsturen } from './application/zaak-doorsturen.js';
import { ZaakSluiten } from './application/zaak-sluiten.js';
import { ZaakeindeInzien } from './application/zaakeinde-inzien.js';

// Doorsturen, sluiten en heropenen (R-091, R-092; ADR-0055; migratie 0135) tegen de echte database, met de app-rol: de rijen, elke lijst die een
// gesloten zaak moet overslaan, de mail na een overlijden met de rol van de kennisgever, en twee consulenten tegelijk (ADR-0033). Geen Keycloak nodig; de
// routes met de guards staan in adapters/http/zaakeinde.controller.test.ts. Een achtervoegsel per run (LES-0011). Alle gegevens synthetisch.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-ZE-${run}`;
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const namen = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', namen);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', namen);
const TEAM = id('team');
const FATIMA = { id: id('C-15'), gemeente: vlietdorp, rollen: ['consulent'] };
const TARA = { id: id('T-1'), gemeente: vlietdorp, rollen: ['toetser', 'besluitvormer'] };
const IRIS = { id: FATIMA.id, gemeente: heuvelstad, rollen: ['consulent'] };
const DOORSTUREN = { soort: 'andere gemeente', naar: 'Heuvelstad', dag: '2027-03-15', reden: 'Synthetische reden.' };

let databases: GemeenteDatabases;
let kennisgever: GemeenteDatabases;
let vd: Kysely<Schema>;
let teller = 0;
let nu = '2027-03-16T09:00:00.000Z';

const opslag = () => new AanvraagOpslag(databases);
const doorsturen = () => new ZaakDoorsturen(opslag(), () => nu, randomUUID);
const sluiten = () => new ZaakSluiten(opslag(), () => nu, randomUUID);
const inzien = () => new ZaakeindeInzien(opslag(), () => nu);
const meldingen = () => new MeldingOpslag(databases);

beforeAll(async () => {
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp);
  if (!verbinding) throw new Error('Geen verbinding voor Vlietdorp');
  vd = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp,
  );
  databases = new GemeenteDatabases(configuratie);
  kennisgever = new GemeenteDatabases(leesKennisgeverConfiguratie(process.env));
  await vd.insertInto('team').values({ id: TEAM, naam: TEAM }).execute();
  await vd.insertInto('medewerker').values({ id: FATIMA.id, weergavenaam: 'Fatima (synthetisch)' }).execute();
});

afterAll(async () => {
  // De tests van migratie 0135 willen terug kunnen: dat kan alleen zonder doorsturing of sluiting.
  await vd?.deleteFrom('doorsturing').where('melding', 'like', id('M-%')).execute();
  await vd?.deleteFrom('zaaksluiting').where('melding', 'like', id('M-%')).execute();
  await vd?.destroy();
  await databases?.onModuleDestroy();
  await kennisgever?.onModuleDestroy();
});

async function maakPersoon(instemming = true): Promise<string> {
  const herkomst = await vd
    .insertInto('herkomst')
    .values({ soort: 'invoer' })
    .returning('id')
    .executeTakeFirstOrThrow();
  const { rows } = await sql<{ id: string }>`insert into persoon (voornamen, achternaam, gegevens_herkomst)
    values ('Kees', 'Synthetisch', ${herkomst.id}) returning id`.execute(vd);
  const persoon = rows[0]?.id;
  if (persoon === undefined) throw new Error('geen persoon');
  if (instemming) {
    await vd
      .insertInto('instemming_portaal')
      .values({ persoon, tijdstip: '2027-01-11T09:00:00.000Z', herkomst: 'melden in het portaal' })
      .execute();
  }
  return persoon;
}

/** Een melding van 2027-01-11 met een verslag van 2027-02-01, en zo nodig een aanvraag van 2027-03-10. */
async function maakZaak(persoon: string, metAanvraag = false) {
  teller += 1;
  const melding = id(`M-${teller}`);
  await vd
    .insertInto('melding')
    .values({
      id: melding,
      meldingsdatum: '2027-01-11',
      toegewezen_aan: FATIMA.id,
      status: 'in behandeling',
      team: TEAM,
    })
    .execute();
  const herkomst = await vd
    .insertInto('herkomst')
    .values({ soort: 'invoer' })
    .returning('id')
    .executeTakeFirstOrThrow();
  await vd
    .insertInto('betrokkenheid')
    .values({ melding, persoon, rol: 'cliënt', koppelgrond: 'zonder BSN', koppelherkomst: herkomst.id })
    .execute();
  const verslag = id(`V-${teller}`);
  await vd.insertInto('verslag').values({ id: verslag, melding }).execute();
  await vd
    .insertInto('verslagversie')
    .values({
      verslag,
      versie: 1,
      verstrekt_op: '2027-02-01T09:00:00.000Z',
      verstrekt_aan: persoon,
      verstrekt_door: FATIMA.id,
    })
    .execute();
  const aanvraag = id(`A-${teller}`);
  if (metAanvraag) {
    await vd
      .insertInto('aanvraag')
      .values({
        id: aanvraag,
        melding,
        voorziening: 'begeleiding',
        aanvraagdatum: '2027-03-10',
        weg: 'portaal',
        ontvangen_op: '2027-03-10T09:15:00.000Z',
        geregistreerd_op: null,
        geregistreerd_door: null,
      })
      .execute();
  }
  const { zaaknummer } = await vd
    .selectFrom('melding')
    .select('zaaknummer')
    .where('id', '=', melding)
    .executeTakeFirstOrThrow();
  return { melding, aanvraag, zaaknummer };
}

const maakTaak = (melding: string, aangemaakt: string) =>
  sql`insert into taak (soort, melding, aangemaakt) values ('overdracht', ${melding}, ${aangemaakt})`.execute(vd);
const berichten = (melding: string) =>
  vd.selectFrom('bericht').select(['id', 'soort', 'inhoud']).where('melding', '=', melding).execute();
const audit = async (melding: string) =>
  (await vd.selectFrom('audit').select(['handeling']).where('object_id', '=', melding).orderBy('id').execute()).map(
    (a) => a.handeling,
  );
const fout = async (belofte: Promise<unknown>): Promise<unknown> =>
  belofte.then(
    () => undefined,
    (f: unknown) => f,
  );
/** Waar Fatima en haar team de zaak zien. */
async function waarTeZien(melding: string) {
  const heeft = (rijen: readonly Zaakmomenten[]) => rijen.some((r) => r.melding.id === melding);
  const stappen = await new StappenOpslag(databases, meldingen()).bijTeams(vlietdorp, [TEAM]);
  const eigen = (await meldingen().toegewezenAan(vlietdorp, FATIMA.id)).find((m) => m.id === melding);
  return {
    status: eigen && toonstatus(eigen),
    taken: (await meldingen().openTakenVan(vlietdorp, FATIMA.id)).filter((t) => t.melding === melding).length,
    stappen: heeft(stappen),
    afgerond: (await meldingen().afgerondeVan(vlietdorp, FATIMA.id, kalenderdatum('2027-02-01')))
      .filter((z) => z.id === melding)
      .map((z) => `${z.wijze} ${z.afgerondOp}`),
  };
}

describe('doorsturen (R-091)', () => {
  it('de rij, het bericht, de status en de lijst Afgerond; een andere gemeente kan er niet bij', async () => {
    const persoon = await maakPersoon();
    const { melding } = await maakZaak(persoon);
    expect(await fout(doorsturen().stuurDoor(IRIS, melding, DOORSTUREN))).toMatchObject({
      name: 'MeldingNietGevonden',
    });

    expect(await doorsturen().stuurDoor(FATIMA, melding, DOORSTUREN)).toEqual({
      melding,
      doorgestuurdOp: '2027-03-15',
      kanaal: 'portaal',
    });

    expect(await waarTeZien(melding)).toEqual({
      status: 'afgerond',
      taken: 0,
      stappen: false,
      afgerond: ['doorgestuurd 2027-03-16'],
    });
    expect(await berichten(melding)).toMatchObject([{ soort: 'doorgestuurd', inhoud: { naar: 'Heuvelstad' } }]);
    expect(await inzien().inzien(FATIMA, melding)).toMatchObject({
      doorsturing: { naar: 'Heuvelstad', door: 'Fatima (synthetisch)', kanaal: 'portaal', vastgelegdOp: '2027-03-16' },
      doorsturenKanNiet: 'doorgestuurd',
    });
    expect(await new PortaalOpslag(databases).zaak(vlietdorp, melding)).toMatchObject({
      status: 'afgerond',
      einde: { soort: 'doorgestuurd', op: '2027-03-15' },
    });
    expect(await audit(melding)).toEqual(['doorsturen', 'raadplegen']);
    expect(await fout(doorsturen().stuurDoor(FATIMA, melding, DOORSTUREN))).toMatchObject({ reden: 'doorgestuurd' });
  });

  it.each(['teruggestuurd', 'vervallen'] as const)(
    'een besluit dat is %s, vraagt na het doorsturen niets meer van de consulent',
    async (wat) => {
      const { melding, aanvraag } = await maakZaak(await maakPersoon(), true);
      await sql`insert into conceptbeschikking (aanvraag, volgnummer, uitkomst, motivering, opgeslagen_door, opgeslagen_op)
        values (${aanvraag}, 1, 'toekenning', 'Synthetisch', ${FATIMA.id}, ${nu})`.execute(vd);
      // Een andere functie dan de gemeente nu heeft: dan is de aanbieding vervallen (R-028).
      await sql`insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op, toets, functie, mandaatbesluit)
        values (${aanvraag}, 1, 1, ${FATIMA.id}, ${nu}, 'altijd', 'een oude functie', 'een oud besluit')`.execute(vd);
      if (wat === 'teruggestuurd') {
        await sql`insert into toets (aanvraag, volgnummer, uitkomst, reden, getoetst_door, getoetst_op)
          values (${aanvraag}, 1, 'teruggestuurd', 'Synthetisch', ${TARA.id}, ${nu})`.execute(vd);
      }
      const openTaken = async () => [
        (await meldingen().openTakenVan(vlietdorp, FATIMA.id)).filter((t) => t.melding === melding).length,
        (await meldingen().inhoud(vlietdorp, melding)).taken.length,
      ];
      expect(await openTaken()).toEqual([1, 1]);
      expect(await aangebodenAanvragen(vd, [melding])).toHaveLength(1);
      await doorsturen().stuurDoor(FATIMA, melding, DOORSTUREN);
      expect(await openTaken()).toEqual([0, 0]);
      // Zet de gemeente de oude functie terug, dan geldt een vervallen aanbieding weer: ook dan staat de zaak niet in de lijst Besluiten.
      expect(await aangebodenAanvragen(vd, [melding])).toEqual([]);
    },
  );

  it('twee keer tegelijk geeft één doorsturing en één bericht', async () => {
    const { melding } = await maakZaak(await maakPersoon());
    const uitkomsten = await Promise.allSettled([1, 2].map(() => doorsturen().stuurDoor(FATIMA, melding, DOORSTUREN)));
    expect(uitkomsten.map((u) => u.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await berichten(melding)).toHaveLength(1);
  });
});

describe('sluiten en heropenen (R-092)', () => {
  it('geen lijst toont de zaak nog; een taak van erna wel; heropenen zet alles terug', async () => {
    const persoon = await maakPersoon();
    const { melding } = await maakZaak(persoon);
    await maakTaak(melding, '2027-03-01T09:00:00.000Z');
    const open = await vd.transaction().execute((trx) => wmoOpenWerk(trx, TEAM, FATIMA.id));
    expect(await waarTeZien(melding)).toMatchObject({
      status: 'in behandeling',
      taken: 1,
      stappen: true,
      afgerond: [],
    });

    await sluiten().sluit(FATIMA, melding, { reden: 'geen aanvraag gedaan' });
    const dicht = { status: 'gesloten', taken: 0, stappen: false, afgerond: ['zaak gesloten 2027-03-16'] };
    expect(await waarTeZien(melding)).toEqual(dicht);
    expect(await vd.transaction().execute((trx) => wmoOpenWerk(trx, TEAM, FATIMA.id))).toBe(open - 1);
    expect(await meldingen().inhoud(vlietdorp, melding)).toMatchObject({
      einde: { soort: 'gesloten', op: '2027-03-16' },
      laatsteVerstrekking: '2027-02-01T09:00:00.000Z',
      taken: [],
    });
    expect(await new PortaalOpslag(databases).meldingenAlsCliënt(vlietdorp, persoon)).toMatchObject([
      { id: melding, status: 'gesloten' },
    ]);
    const { status } = await vd
      .selectFrom('melding')
      .select('status')
      .where('id', '=', melding)
      .executeTakeFirstOrThrow();
    expect(status).toBe('in behandeling');

    // Wat er na het sluiten nog binnenkomt, moet iemand zien.
    await maakTaak(melding, '2027-03-17T09:00:00.000Z');
    expect(await waarTeZien(melding)).toMatchObject({ status: 'gesloten', taken: 1, stappen: true });

    // Eén taak: de nieuwste overdracht telt (R-010).
    nu = '2027-03-18T09:00:00.000Z';
    await sluiten().heropen(FATIMA, melding);
    expect(await waarTeZien(melding)).toEqual({ status: 'in behandeling', taken: 1, stappen: true, afgerond: [] });
    expect((await inzien().inzien(FATIMA, melding)).verloop).toMatchObject([
      { handeling: 'gesloten', dag: '2027-03-16', kanaal: 'portaal' },
      { handeling: 'heropend', dag: '2027-03-18' },
    ]);
    nu = '2027-03-16T09:00:00.000Z';
  });

  it('een aanvraag bij een gesloten zaak opent haar in dezelfde transactie', async () => {
    const { melding } = await maakZaak(await maakPersoon());
    await sluiten().sluit(FATIMA, melding, { reden: 'cliënt wil niet verder', dag: '2027-03-15', weg: 'telefoon' });
    const registreren = new AanvraagRegistreren(opslag(), () => nu, randomUUID);
    await registreren.registreer(FATIMA, melding, {
      voorziening: 'begeleiding',
      weg: 'post',
      dagVanOntvangst: '2027-03-16',
    });
    expect((await inzien().inzien(FATIMA, melding)).verloop).toMatchObject([
      { handeling: 'gesloten', latenWeten: { dag: '2027-03-15', weg: 'telefoon' } },
      { handeling: 'heropend', bijAanvraag: true },
    ]);
    expect(await audit(melding)).toEqual(['zaak sluiten', 'zaak heropenen', 'raadplegen']);
  });

  it('dubbel: alleen een lopende zaak van dezelfde cliënt; houdt een ander die vast, dan bezet', async () => {
    const kees = await maakPersoon();
    const een = await maakZaak(kees, true);
    const twee = await maakZaak(kees, true);
    const ander = await maakZaak(await maakPersoon(), true);
    const sluit = (andereZaak: string) => sluiten().sluit(FATIMA, twee.melding, { reden: 'dubbel', andereZaak });
    for (const nummer of [ander.zaaknummer, twee.zaaknummer, '1999-000001']) {
      expect(await fout(sluit(nummer))).toMatchObject({ reden: 'andere zaak niet gevonden' });
    }
    await vd.transaction().execute(async (trx: Transaction<Schema>) => {
      await trx.selectFrom('melding').select('id').where('id', '=', een.melding).forNoKeyUpdate().execute();
      expect(await fout(sluit(een.zaaknummer))).toBeInstanceOf(MeldingBezet);
    });
    expect((await audit(twee.melding)).at(-1)).toBe('zaak sluiten bezet');
    expect(await sluit(een.zaaknummer)).toMatchObject({ reden: 'dubbel', kanaal: 'portaal' });
    // Andersom kan nu niet: de zaak die doorloopt, moet open zijn.
    expect(
      await fout(sluiten().sluit(FATIMA, een.melding, { reden: 'dubbel', andereZaak: twee.zaaknummer })),
    ).toMatchObject({ reden: 'andere zaak niet gevonden' });
  });

  it('overleden: het besluit gaat van de lijst, en er gaat geen mail meer uit, tot de zaak weer opengaat', async () => {
    const { melding, aanvraag } = await maakZaak(await maakPersoon(), true);
    await sql`insert into conceptbeschikking (aanvraag, volgnummer, uitkomst, motivering, opgeslagen_door, opgeslagen_op)
      values (${aanvraag}, 1, 'toekenning', 'Synthetisch', ${FATIMA.id}, ${nu})`.execute(vd);
    await sql`insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
      values (${aanvraag}, 1, 1, ${FATIMA.id}, ${nu})`.execute(vd);
    const opDeLijst = async () =>
      (await opslag().binnen(vlietdorp, (o) => o.aangebodenAanvragen())).some((a) => a.aanvraag === aanvraag);
    await vd
      .insertInto('bericht')
      .values({
        id: id('BER'),
        persoon: (
          await vd
            .selectFrom('betrokkenheid')
            .select('persoon')
            .where('melding', '=', melding)
            .executeTakeFirstOrThrow()
        ).persoon,
        melding,
        soort: 'aanvraag ingetrokken',
        inhoud: JSON.stringify({ synthetisch: true }),
        // Ver terug, zodat het vooraan staat in een ronde.
        toegankelijk_op: '2000-01-01T09:00:00.000Z',
      })
      .execute();
    const post = new KennisgevingOpslag(kennisgever);
    const klaar = async () => (await post.openBerichten(vlietdorp, nu)).some((b) => b.id === id('BER'));
    const inSlot = () => post.metSlot(vlietdorp, id('BER'), async () => 'mag');
    expect([await opDeLijst(), await klaar(), await inSlot()]).toEqual([true, true, 'mag']);

    expect(await sluiten().sluit(FATIMA, melding, { reden: 'overleden' })).toMatchObject({ kanaal: null });
    expect([await opDeLijst(), await klaar(), await inSlot()]).toEqual([false, false, undefined]);
    expect((await new Besluiten(opslag(), () => nu).lijst(TARA)).besluiten.some((b) => b.aanvraag === aanvraag)).toBe(
      false,
    );
    expect(await berichten(melding)).toHaveLength(1);

    await sluiten().heropen(FATIMA, melding);
    expect([await opDeLijst(), await klaar()]).toEqual([true, true]);
  });
});
