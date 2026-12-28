import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Keten } from '../berichtenverkeer/application/keten.js';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie, leesKetenverzenderConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { TESTBSN_ZONDER_PERSOON } from '../testhulp/bsn.testhulp.js';
import { KetenMetUitval } from '../testhulp/keten-uitval.testhulp.js';
import { slotOpBericht, VerzendOpslag } from './adapters/database/verzend-opslag.js';
import { IwmoBerichten } from './adapters/iwmo/iwmo-berichten.js';
import { IwmoXsd } from './adapters/iwmo/xsd.js';
import { type Gedrag, NagebootsteKeten } from '../berichtenverkeer/adapters/keten/nagebootste-keten.js';
import { aanwijzingUitDatabase, kopUitDatabase } from './adapters/keten/aanwijzing.js';
import { Ketenverzender, type Verzendtransacties } from './application/ketenverzender.js';
import type { Toewijzingsbericht } from '../berichtenverkeer/domain/toewijzingsbericht.js';

// De verzender tegen de echte database, als de rol ketenverzender_<gemeente> (R-032, R-033; ADR-0038, optie 4A en
// 5A; migratie 0032 en 0033), met de nagebootste keten en de echte XSD's van iWmo 3.2 (eerst
// `bash scripts/ci/iwmo-xsd.sh`). De beheerrol zet per test een eigen beschikking, toewijzing en bericht klaar, en zo
// nodig de aanwijzing voor de nagebootste keten. De wachtrij is gedeeld met andere tests (LES-0011): een ronde doet
// ook hun berichten; elke test kijkt alleen naar het eigen bericht, en laat aan het eind geen bericht achter dat
// eeuwig in de wachtrij blijft. Geen Keycloak nodig. Vereist KETENVERZENDER_<NAAM>_PASSWORD.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-KV-${run}`;

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const namen = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', namen);
const NU = '2027-02-15T10:00:00.000Z';

let beheerder: Kysely<Schema>;
let databases: GemeenteDatabases;
let xsd: IwmoXsd;
let berichten: IwmoBerichten;
let verzender: Ketenverzender;
let opslag: VerzendOpslag;
let teller = 0;
const aanvragen: string[] = [];

beforeAll(() => {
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
  databases = new GemeenteDatabases(leesKetenverzenderConfiguratie(process.env));
  xsd = IwmoXsd.laad();
  berichten = new IwmoBerichten(xsd);
  opslag = new VerzendOpslag(databases);
  verzender = new Ketenverzender(
    opslag,
    new NagebootsteKeten(
      berichten,
      aanwijzingUitDatabase(databases),
      kopUitDatabase(databases, berichten),
      () => '2027-02-16',
    ),
    berichten,
  );
});

afterAll(async () => {
  // Niets eeuwig in de wachtrij laten: wat deze run liet wachten of mislukken, mag nu door (LES-0011).
  if (aanvragen.length > 0) {
    await beheerder
      .updateTable('nagebootste_keten_aanwijzing')
      .set({ gedrag: 'goedkeuren' })
      .where('aanvraag', 'in', aanvragen)
      .execute();
    await verzender.ronde(vlietdorp, '2027-03-01T10:00:00.000Z');
  }
  xsd?.sluit();
  await beheerder?.destroy();
  await databases?.onModuleDestroy();
});

/**
 * Een bekendgemaakte beschikking met een toewijzing en een WMO301 in de wachtrij (GC-158: bekendgemaakt op 2027-02-15
 * om 11:00 Nederlandse tijd), met zo nodig een aanwijzing voor de nagebootste keten. De cliënt in het bericht is
 * verzonnen, met een gereserveerd testnummer.
 */
async function berichtInWachtrij(gedrag?: Gedrag) {
  teller += 1;
  const melding = id(`M-${teller}`);
  const aanvraag = id(`A-${teller}`);
  aanvragen.push(aanvraag);
  const team = await beheerder.selectFrom('team').select('id').executeTakeFirstOrThrow();
  await beheerder
    .insertInto('melding')
    .values({ id: melding, meldingsdatum: '2027-01-11', team: team.id, toegewezen_aan: null })
    .execute();
  await beheerder
    .insertInto('aanvraag')
    .values({
      id: aanvraag,
      melding,
      voorziening: 'hulp-bij-het-huishouden',
      aanvraagdatum: '2027-02-08',
      weg: 'portaal',
      ontvangen_op: '2027-02-08T09:15:00Z',
    })
    .execute();
  await beheerder
    .insertInto('conceptbeschikking')
    .values({
      aanvraag,
      volgnummer: 1,
      motivering: 'Synthetische motivering.',
      ingangsdatum: '2027-03-01',
      einddatum: '2027-08-31',
      omvang_volume: 3,
      omvang_eenheid: 'uur',
      omvang_frequentie: 'per week',
      opgeslagen_door: 'C-15',
      opgeslagen_op: '2027-02-09T09:00:00Z',
    })
    .execute();
  await beheerder
    .insertInto('aanbieding')
    .values({ aanvraag, volgnummer: 1, aangeboden_door: 'C-15', aangeboden_op: '2027-02-09T10:00:00Z' })
    .execute();
  await beheerder
    .insertInto('beschikking')
    .values({
      aanvraag,
      volgnummer: 1,
      inhoud: JSON.stringify({ tekst: 'synthetisch' }),
      sjabloonversie: '1',
      toets: 'altijd',
      dagtekening: '2027-02-15',
      bekendgemaakt_op: '2027-02-15T10:00:00Z',
      vastgesteld_door: 'B-1',
    })
    .execute();
  if (gedrag !== undefined) {
    await beheerder.insertInto('nagebootste_keten_aanwijzing').values({ aanvraag, gedrag }).execute();
  }
  const nummer = async (reeks: string) =>
    Number((await sql<{ n: string }>`select nextval(${reeks}) as n`.execute(beheerder)).rows[0]?.n);
  const toewijzingsnummer = await nummer('toewijzingsnummer_reeks');
  const identificatie = String(await nummer('berichtidentificatie_reeks'));
  const toewijzing = (
    await beheerder
      .insertInto('toewijzing_aanbieder')
      .values({
        aanvraag,
        melding,
        toewijzingsnummer,
        aanbieder: 'aanbieder-vlietdorp',
        categorie: '01',
        code: 'VH01',
        toegewezen_op: '2027-02-15T10:00:00Z',
        ingangsdatum: '2027-03-01',
        einddatum: '2027-08-31',
        omvang_volume: 3,
        omvang_eenheid: 'uur',
        omvang_frequentie: 'per week',
      })
      .returning('id')
      .executeTakeFirstOrThrow()
  ).id;
  const inhoud: Toewijzingsbericht = {
    afzender: '0518',
    ontvanger: '00000001',
    identificatie,
    dagtekening: '2027-02-15',
    client: {
      bsn: TESTBSN_ZONDER_PERSOON,
      geboortedatum: '1970-01-01',
      geslacht: 'onbekend',
      naam: { geslachtsnaam: 'Voorbeeld', voorvoegsel: 'van', voornamen: 'Sam' },
      adres: { straat: 'Voorbeeldstraat', huisnummer: 12, postcode: '0000ZZ', plaats: 'Vlietdorp' },
    },
    product: {
      toewijzingsnummer,
      categorie: '01',
      code: 'VH01',
      toewijzingsdatum: '2027-02-15',
      toewijzingstijd: '11:00:00',
      ingangsdatum: '2027-03-01',
      einddatum: '2027-08-31',
      omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
    },
  };
  const bericht = (
    await beheerder
      .insertInto('uitgaand_bericht')
      .values({
        toewijzing,
        soort: 'WMO301',
        identificatie,
        dagtekening: '2027-02-15',
        aanleiding: 'bekendmaking',
        inhoud: berichten.maakToewijzingsbericht(inhoud),
        gemaakt_op: '2027-02-15T10:00:00Z',
      })
      .returning('id')
      .executeTakeFirstOrThrow()
  ).id;
  return { aanvraag, melding, bericht, identificatie };
}

const pogingen = (bericht: string) =>
  beheerder
    .selectFrom('verzendpoging')
    .select(['volgnummer', 'uitkomst'])
    .where('bericht', '=', bericht)
    .orderBy('volgnummer')
    .execute();

const retour = (bericht: string) =>
  beheerder.selectFrom('retourbericht').selectAll().where('bericht', '=', bericht).executeTakeFirst();

const audit = async (bericht: string) =>
  (
    await beheerder
      .selectFrom('audit')
      .select(['actor', 'actortype', 'handeling', 'doel', 'gemeente'])
      .where('objecttype', '=', 'uitgaand bericht')
      .where('object_id', '=', bericht)
      .orderBy('id')
      .execute()
  ).map((r) => ({ ...r }));

const taken = (melding: string) =>
  beheerder
    .selectFrom('taak')
    .select(['soort', 'uitgaand_bericht', 'aanleiding', 'persoon', 'kandidaat', 'correctieverzoek'])
    .where('melding', '=', melding)
    .execute();

const REGEL = { actor: 'ketenverzender', actortype: 'systeem', doel: 'levering door aanbieder', gemeente: 'vlietdorp' };

async function zetAanwijzing(aanvraag: string, gedrag: Gedrag): Promise<void> {
  await beheerder
    .updateTable('nagebootste_keten_aanwijzing')
    .set({ gedrag })
    .where('aanvraag', '=', aanvraag)
    .execute();
}

describe('de verzender als ketenverzender_<gemeente> (ADR-0038, optie 4A)', () => {
  it('GC-158 en GC-165: aanbieden, aangenomen, een goedkeurend retourbericht; elk met een auditregel', async () => {
    const { bericht, identificatie } = await berichtInWachtrij();

    await verzender.ronde(vlietdorp, NU);

    expect(await pogingen(bericht)).toEqual([{ volgnummer: 1, uitkomst: 'aangenomen' }]);
    expect(await retour(bericht)).toMatchObject({
      uitkomst: 'goedgekeurd',
      retourcodes: [],
      identificatie_retour: `R${identificatie}`,
    });
    expect(await audit(bericht)).toEqual([
      { ...REGEL, handeling: 'verstrekken aan aanbieder begonnen' },
      { ...REGEL, handeling: 'verstrekken aan aanbieder' },
      { ...REGEL, handeling: 'retourbericht verwerken' },
    ]);
  });

  it('een tweede ronde doet niets meer met een afgehandeld bericht', async () => {
    const { bericht } = await berichtInWachtrij();
    await verzender.ronde(vlietdorp, NU);

    await verzender.ronde(vlietdorp, '2027-02-16T10:00:00.000Z');

    expect(await pogingen(bericht)).toHaveLength(1);
    expect(await audit(bericht)).toHaveLength(3);
  });

  it('een afkeurend retourbericht wordt bewaard met de retourcode, zonder de cliënt (GC-164)', async () => {
    const { bericht } = await berichtInWachtrij('afkeuren');

    await verzender.ronde(vlietdorp, NU);

    const rij = await retour(bericht);
    expect(rij).toMatchObject({ uitkomst: 'afgekeurd', retourcodes: ['0001'] });
    expect(JSON.stringify(rij)).not.toContain(TESTBSN_ZONDER_PERSOON);
    expect((await audit(bericht)).map((r) => r.handeling)).toEqual([
      'verstrekken aan aanbieder begonnen',
      'verstrekken aan aanbieder',
      'retourbericht verwerken',
    ]);
  });

  it('de afkeur wordt meteen een taak retourbericht bij de melding, zonder iets van de cliënt (GC-164)', async () => {
    const { melding, bericht } = await berichtInWachtrij('afkeuren');

    await verzender.ronde(vlietdorp, NU);
    await verzender.ronde(vlietdorp, '2027-02-16T10:00:00.000Z');

    expect(await taken(melding)).toEqual([
      {
        soort: 'retourbericht',
        uitgaand_bericht: bericht,
        aanleiding: 'afgekeurd',
        persoon: null,
        kandidaat: null,
        correctieverzoek: null,
      },
    ]);
  });

  it('een goedkeuring geeft geen taak (GC-165)', async () => {
    const { melding } = await berichtInWachtrij();

    await verzender.ronde(vlietdorp, NU);

    expect(await taken(melding)).toEqual([]);
  });

  it('op de laatste dag van de retourtermijn geen taak, op de werkdag erna één, en daarna geen tweede (GC-163)', async () => {
    const { aanvraag, melding, bericht } = await berichtInWachtrij('geen antwoord');
    // Aangenomen op maandag 2027-02-15; de termijn loopt tot en met donderdag 2027-02-18.
    await verzender.ronde(vlietdorp, NU);

    await verzender.ronde(vlietdorp, '2027-02-18T10:00:00.000Z');
    expect(await taken(melding)).toEqual([]);

    await verzender.ronde(vlietdorp, '2027-02-19T10:00:00.000Z');
    await verzender.ronde(vlietdorp, '2027-02-22T10:00:00.000Z');

    expect(await taken(melding)).toMatchObject([
      { soort: 'retourbericht', uitgaand_bericht: bericht, aanleiding: 'uitgebleven' },
    ]);
    expect((await audit(bericht)).map((r) => r.handeling)).toEqual([
      'verstrekken aan aanbieder begonnen',
      'verstrekken aan aanbieder',
      'retourbericht uitgebleven',
    ]);

    // Komt het antwoord alsnog en keurt het af, dan blijft het bij die ene open taak.
    await zetAanwijzing(aanvraag, 'afkeuren');
    await verzender.ronde(vlietdorp, '2027-02-23T10:00:00.000Z');
    expect(await retour(bericht)).toMatchObject({ uitkomst: 'afgekeurd' });
    expect(await taken(melding)).toHaveLength(1);
  });

  it('is de taak niet verzonden al afgehandeld, dan geeft een late afkeur een nieuwe open taak (GC-210)', async () => {
    const { aanvraag, melding, bericht } = await berichtInWachtrij('transportfout');
    await verzender.ronde(vlietdorp, NU);
    await verzender.ronde(vlietdorp, '2027-02-19T09:00:00.000Z');
    const [taak] = await beheerder.selectFrom('taak').select('id').where('uitgaand_bericht', '=', bericht).execute();
    await beheerder
      .insertInto('taakafhandeling')
      .values({
        taak: taak!.id,
        afgehandeld_door: 'proef',
        tijdstip: '2027-02-19T10:00:00.000Z',
        reden: 'synthetische reden',
      })
      .execute();

    await zetAanwijzing(aanvraag, 'afkeuren');
    await verzender.ronde(vlietdorp, '2027-02-22T09:00:00.000Z');
    await verzender.ronde(vlietdorp, '2027-02-23T09:00:00.000Z');

    expect((await taken(melding)).map((t) => t.aanleiding).sort()).toEqual(['afgekeurd', 'niet verzonden']);
  });

  it('de database weigert een tweede taak met dezelfde aanleiding bij een bericht, en een taak retourbericht zonder bericht of aanleiding', async () => {
    const { melding, bericht } = await berichtInWachtrij('afkeuren');
    await verzender.ronde(vlietdorp, NU);
    const db = databases.voor(vlietdorp);
    const taak = { soort: 'retourbericht', melding, persoon: null, kandidaat: null, correctieverzoek: null };

    await expect(
      db
        .insertInto('taak')
        .values({ ...taak, uitgaand_bericht: bericht, aanleiding: 'afgekeurd' })
        .execute(),
    ).rejects.toThrow(/taak_een_per_bericht_en_aanleiding/);
    await expect(
      db
        .insertInto('taak')
        .values({ ...taak, aanleiding: 'afgekeurd' })
        .execute(),
    ).rejects.toThrow(/taak_compleet_per_soort/);
    await expect(
      db
        .insertInto('taak')
        .values({ ...taak, uitgaand_bericht: bericht, aanleiding: 'iets anders' })
        .execute(),
    ).rejects.toThrow(/taak_compleet_per_soort/);
    await expect(
      db
        .insertInto('taak')
        .values({ ...taak, soort: 'overdracht', uitgaand_bericht: bericht, aanleiding: 'afgekeurd' })
        .execute(),
    ).rejects.toThrow(/taak_retourbericht_alleen_bij_soort/);
  });

  it('zonder antwoord blijft het bericht op retour wachten; komt het antwoord later, dan wordt het verwerkt (GC-163)', async () => {
    const { aanvraag, bericht } = await berichtInWachtrij('geen antwoord');

    await verzender.ronde(vlietdorp, NU);
    await verzender.ronde(vlietdorp, '2027-02-16T10:00:00.000Z');

    expect(await pogingen(bericht)).toEqual([{ volgnummer: 1, uitkomst: 'aangenomen' }]);
    expect(await retour(bericht)).toBeUndefined();
    expect(await opslag.wachtendOpRetour(vlietdorp)).toContain(bericht);

    await zetAanwijzing(aanvraag, 'goedkeuren');
    await verzender.ronde(vlietdorp, '2027-02-17T10:00:00.000Z');

    expect(await retour(bericht)).toMatchObject({ uitkomst: 'goedgekeurd' });
    expect(await opslag.wachtendOpRetour(vlietdorp)).not.toContain(bericht);
  });

  it('na een transportfout hetzelfde bericht opnieuw, pas na de wachttijd; één verstrekking in de audit (GC-167)', async () => {
    const { aanvraag, bericht } = await berichtInWachtrij('transportfout');

    await verzender.ronde(vlietdorp, NU);
    expect(await pogingen(bericht)).toEqual([{ volgnummer: 1, uitkomst: 'transportfout' }]);
    expect(await opslag.teVersturen(vlietdorp, '2027-02-15T10:04:00.000Z', 300)).not.toContain(bericht);
    expect(await opslag.teVersturen(vlietdorp, '2027-02-15T10:05:00.000Z', 300)).toContain(bericht);

    await zetAanwijzing(aanvraag, 'goedkeuren');
    await verzender.ronde(vlietdorp, '2027-02-15T10:04:00.000Z');
    expect(await pogingen(bericht)).toHaveLength(1);
    await verzender.ronde(vlietdorp, '2027-02-15T10:05:00.000Z');

    expect(await pogingen(bericht)).toEqual([
      { volgnummer: 1, uitkomst: 'transportfout' },
      { volgnummer: 2, uitkomst: 'aangenomen' },
    ]);
    expect((await audit(bericht)).map((r) => r.handeling)).toEqual([
      'verstrekken aan aanbieder begonnen',
      'verstrekken aan aanbieder mislukt',
      'verstrekken aan aanbieder begonnen',
      'verstrekken aan aanbieder',
      'retourbericht verwerken',
    ]);
    expect(
      await beheerder.selectFrom('uitgaand_bericht').select('id').where('id', '=', bericht).execute(),
    ).toHaveLength(1);
  });

  it('AUD-043: de database weigert steeds iets bij één bericht; het volgende gaat weg, en na de termijn komt er een taak', async () => {
    const kapot = await berichtInWachtrij();
    const heel = await berichtInWachtrij();
    const weigert: Verzendtransacties = {
      teVersturen: (...vraag) => opslag.teVersturen(...vraag),
      wachtendOpRetour: (...vraag) => opslag.wachtendOpRetour(...vraag),
      metSlot: (gemeente, bericht, werk) =>
        opslag.metSlot(gemeente, bericht, (o) =>
          // Een poging zonder tijdstip: de insert mislukt, en daarmee is de hele transactie van dit bericht onbruikbaar.
          werk(
            bericht === kapot.bericht
              ? { ...o, voegPogingToe: (poging) => o.voegPogingToe({ ...poging, tijdstip: null as never }) }
              : o,
          ),
        ),
    };
    const metKapotBericht = new Ketenverzender(
      weigert,
      new NagebootsteKeten(
        berichten,
        aanwijzingUitDatabase(databases),
        kopUitDatabase(databases, berichten),
        () => '2027-02-16',
      ),
      berichten,
    );

    const verslag = await metKapotBericht.ronde(vlietdorp, NU);

    expect(verslag.onverwacht.map((m) => m.bericht)).toEqual([kapot.bericht]);
    expect(await pogingen(kapot.bericht)).toEqual([]);
    expect(await audit(kapot.bericht)).toEqual([]);
    expect(await taken(kapot.melding)).toEqual([]);
    expect(await retour(heel.bericht)).toMatchObject({ uitkomst: 'goedgekeurd' });

    await metKapotBericht.ronde(vlietdorp, '2027-02-19T10:00:00.000Z');
    await metKapotBericht.ronde(vlietdorp, '2027-02-22T10:00:00.000Z');

    expect(await taken(kapot.melding)).toMatchObject([{ soort: 'retourbericht', aanleiding: 'niet verzonden' }]);
    expect((await audit(kapot.bericht)).map((r) => r.handeling)).toEqual(['bericht niet verzonden']);
  });

  it('AUD-044: valt de database weg na het aannemen, dan staat de poging er zonder uitkomst; daarna hetzelfde bericht opnieuw', async () => {
    const { melding, bericht, identificatie } = await berichtInWachtrij();
    const echt = new NagebootsteKeten(
      berichten,
      aanwijzingUitDatabase(databases),
      kopUitDatabase(databases, berichten),
      () => '2027-02-16',
    );
    const uitval = new KetenMetUitval(echt, beheerder, slotOpBericht);
    const alleenDit: Verzendtransacties = {
      teVersturen: async (...vraag) => (await opslag.teVersturen(...vraag)).filter((b) => b === bericht),
      wachtendOpRetour: async () => [],
      metSlot: (...vraag) => opslag.metSlot(...vraag),
    };

    const verslag = await new Ketenverzender(alleenDit, uitval, berichten).ronde(vlietdorp, NU);

    expect(verslag).toMatchObject({ aangenomen: 0, onverwacht: [{ bericht }] });
    expect(uitval.aangenomen).toEqual([identificatie]);
    expect(await pogingen(bericht)).toEqual([{ volgnummer: 1, uitkomst: 'onbekend' }]);
    expect(await audit(bericht)).toEqual([{ ...REGEL, handeling: 'verstrekken aan aanbieder begonnen' }]);

    // Pas na de wachttijd gaat hetzelfde bericht opnieuw, met dezelfde identificatie; wat er stond, blijft staan.
    await verzender.ronde(vlietdorp, '2027-02-15T10:04:00.000Z');
    expect(await pogingen(bericht)).toHaveLength(1);
    await verzender.ronde(vlietdorp, '2027-02-15T10:05:00.000Z');
    expect(await pogingen(bericht)).toEqual([
      { volgnummer: 1, uitkomst: 'onbekend' },
      { volgnummer: 2, uitkomst: 'aangenomen' },
    ]);
    expect(await retour(bericht)).toMatchObject({ uitkomst: 'goedgekeurd', identificatie_retour: `R${identificatie}` });
    expect(await taken(melding)).toEqual([]);
  });

  it('twee verzenders tegelijk: wie het slot niet krijgt, slaat het bericht over (KB-T1)', async () => {
    const { bericht } = await berichtInWachtrij('geen antwoord');

    const uitkomst = await opslag.metSlot(vlietdorp, bericht, async () => {
      const tweede = await opslag.metSlot(vlietdorp, bericht, async () => 'tweede kreeg het slot');
      return tweede ?? 'tweede sloeg over';
    });

    expect(uitkomst).toBe('tweede sloeg over');
  });

  it('twee verzendrondes tegelijk: het bericht gaat één keer weg, met één poging en één verstrekking (KB-T1, ADR-0044)', async () => {
    const { bericht } = await berichtInWachtrij();
    const echt = new NagebootsteKeten(
      berichten,
      aanwijzingUitDatabase(databases),
      kopUitDatabase(databases, berichten),
      () => '2027-02-16',
    );
    let aangeboden = 0;
    let isBezig = () => {};
    const bezig = new Promise<void>((klaar) => (isBezig = klaar));
    let laatLos = () => {};
    const vrij = new Promise<void>((klaar) => (laatLos = klaar));
    // De keten houdt het antwoord op dit ene bericht vast tot de andere ronde klaar is.
    const traag: Keten = {
      biedAan: async (gemeente, b) => {
        if (b.id === bericht) {
          aangeboden += 1;
          isBezig();
          await vrij;
        }
        return echt.biedAan(gemeente, b);
      },
      haalRetourOp: (gemeente, b) => echt.haalRetourOp(gemeente, b),
    };
    const eerste = new Ketenverzender(opslag, traag, berichten).ronde(vlietdorp, NU);
    await bezig;

    // De eerste heeft het slot en is nog bezig. Zijn poging staat al vast, zonder uitkomst (AUD-044): voor de tweede is het bericht nog
    // niet aan de beurt, en met een lijst van vóór die poging slaat hij het over.
    expect(await pogingen(bericht)).toEqual([{ volgnummer: 1, uitkomst: 'onbekend' }]);
    expect(await opslag.teVersturen(vlietdorp, NU, 300)).not.toContain(bericht);
    const later = '2027-02-15T10:05:00.000Z';
    expect(await opslag.teVersturen(vlietdorp, later, 300)).toContain(bericht);
    await new Ketenverzender(opslag, traag, berichten).ronde(vlietdorp, later);
    expect(await pogingen(bericht)).toHaveLength(1);
    laatLos();
    await eerste;
    // Ook een derde ronde met een lijst van vóór het slot biedt het niet nog eens aan.
    const oudeLijst: Verzendtransacties = {
      teVersturen: async () => [bericht],
      wachtendOpRetour: async () => [],
      metSlot: (gemeente, id, werk) => opslag.metSlot(gemeente, id, werk),
    };
    await new Ketenverzender(oudeLijst, traag, berichten).ronde(vlietdorp, NU);

    expect(aangeboden).toBe(1);
    expect(await pogingen(bericht)).toEqual([{ volgnummer: 1, uitkomst: 'aangenomen' }]);
    expect((await audit(bericht)).map((r) => r.handeling)).toEqual([
      'verstrekken aan aanbieder begonnen',
      'verstrekken aan aanbieder',
      'retourbericht verwerken',
    ]);
  });

  it('de database weigert een tweede poging `aangenomen` en een tweede retourbericht (K4)', async () => {
    const { bericht } = await berichtInWachtrij();
    await verzender.ronde(vlietdorp, NU);
    const db = databases.voor(vlietdorp);

    await expect(
      db.insertInto('verzendpoging').values({ bericht, volgnummer: 2, tijdstip: NU, uitkomst: 'aangenomen' }).execute(),
    ).rejects.toThrow(/verzendpoging_een_aangenomen/);
    await expect(
      db
        .insertInto('retourbericht')
        .values({
          bericht,
          uitkomst: 'afgekeurd',
          retourcodes: ['0001'],
          identificatie_retour: 'X',
          dagtekening_retour: '2027-02-16',
          ontvangen_op: NU,
        })
        .execute(),
    ).rejects.toThrow(/retourbericht_pkey/);
  });
});

describe('de rol ketenverzender_<gemeente> en de aanwijzing voor de nagebootste keten (migratie 0033)', () => {
  it('leest de aanwijzing en mag haar niet toevoegen, wijzigen of verwijderen', async () => {
    const { aanvraag } = await berichtInWachtrij('geen antwoord');
    const db = databases.voor(vlietdorp);

    expect(
      await db.selectFrom('nagebootste_keten_aanwijzing').select('gedrag').where('aanvraag', '=', aanvraag).execute(),
    ).toEqual([{ gedrag: 'geen antwoord' }]);
    for (const opdracht of [
      sql`insert into nagebootste_keten_aanwijzing (aanvraag, gedrag) values ('x', 'afkeuren')`,
      sql`update nagebootste_keten_aanwijzing set gedrag = 'goedkeuren'`,
      sql`delete from nagebootste_keten_aanwijzing`,
    ]) {
      await expect(opdracht.execute(db)).rejects.toThrow(/permission denied/);
    }
  });

  it('de database weigert een onbekend gedrag en een aanwijzing bij een onbekende aanvraag', async () => {
    await expect(
      beheerder
        .insertInto('nagebootste_keten_aanwijzing')
        .values({ aanvraag: id('bestaat-niet'), gedrag: 'afkeuren' })
        .execute(),
    ).rejects.toThrow(/foreign key/);
    const { aanvraag } = await berichtInWachtrij();
    await expect(
      beheerder.insertInto('nagebootste_keten_aanwijzing').values({ aanvraag, gedrag: 'iets anders' }).execute(),
    ).rejects.toThrow(/nagebootste_keten_aanwijzing_gedrag_geldig/);
  });

  it('de verzender leest geen persoon, melding, aanvraag of beschikking, en wijzigt de wachtrij niet (optie 3A)', async () => {
    const db = databases.voor(vlietdorp);
    for (const opdracht of [
      sql`select 1 from persoon`,
      sql`select 1 from melding`,
      sql`select 1 from aanvraag`,
      sql`select 1 from beschikking`,
      sql`update uitgaand_bericht set identificatie = 'x'`,
      sql`delete from verzendpoging`,
      sql`update retourbericht set uitkomst = 'goedgekeurd'`,
      sql`select 1 from audit`,
      // Van een taak alleen of ze er is (migratie 0034): niet de persoon of de kandidaat, en niet afhandelen.
      sql`select persoon from taak`,
      sql`select melding from taak`,
      sql`update taak set aanleiding = 'afgekeurd'`,
      sql`delete from taak`,
      sql`insert into taakafhandeling (taak, afgehandeld_door, tijdstip) values ('x', 'x', now())`,
    ]) {
      await expect(opdracht.execute(db)).rejects.toThrow(/permission denied/);
    }
  });
});
