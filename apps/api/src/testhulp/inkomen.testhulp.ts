import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import type { Schema } from '../database/schema.js';
import type { Inkomensdocumentsoort } from '../inkomen/domain/document.js';
import { PARAMETERS, type Parameternaam } from '../inkomen/domain/parameters.js';
import { leesOndertekening } from '../ondertekening/adapters/database/ondertekening-lezen.js';
import type { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { NIET_IN_DE_LIJST } from '../inkomen/adapters/database/raadplegingen-opslag.js';
import { InkomensOpslag } from '../inkomen/adapters/database/inkomens-opslag.js';
import { isZelfdeOndertekening } from '../ondertekening/domain/ondertekening.js';
import { zetOndertekening } from './ondertekening.testhulp.js';

// Wat een integratietest van Inkomen als beheerrol klaarzet (R-060 van inkomen). Herhaalbaar: het team kan van een vorige run al bestaan.

export const TESTTEAM_INKOMEN = 'inkomen';

/** Het team van Inkomen bestaat en is ingesteld als team voor nieuwe aanvragen. */
export async function zetInkomensteam(beheer: Kysely<Schema>): Promise<void> {
  await beheer
    .insertInto('team')
    .values({ id: TESTTEAM_INKOMEN, naam: 'Team Inkomen', domein: 'inkomen' })
    .onConflict((c) => c.column('id').doNothing())
    .execute();
  await beheer.updateTable('gemeente_instelling').set({ inkomensteam: TESTTEAM_INKOMEN }).execute();
  const ondertekening = {
    functie: 'teammanager Inkomen',
    mandaatbesluit: 'Mandaatbesluit Inkomen 2027 (synthetisch)',
  };
  if (!isZelfdeOndertekening(await leesOndertekening(beheer, 'inkomen'), ondertekening)) {
    await zetOndertekening(beheer, 'inkomen', ondertekening);
  }
}

/** De vermogensgrens van B-076 voor de eerste helft van 2027, als het commando `normen` nog niet draaide. */
export async function zetVermogensgrens(beheer: Kysely<Schema>): Promise<void> {
  await zetParameter(beheer, 'vermogensgrens alleenstaande', 826_500);
  await zetParameter(beheer, 'vermogensgrens gehuwden', 1_653_000);
}

/** De bedragen van B-076 en het verzonnen beleid van Vlietdorp (R-065), voor zover ze er nog niet staan. */
export async function zetBedragenEnBeleid(beheer: Kysely<Schema>): Promise<void> {
  await zetParameter(beheer, 'norm alleenstaande', 144_805);
  await zetParameter(beheer, 'norm gehuwden', 206_863);
  await zetVermogensgrens(beheer);
  await zetParameter(beheer, 'drempelbedrag', 18_100);
  await zetParameter(beheer, 'vrijgesteld percentage', 12_000);
  await zetParameter(beheer, 'draagkrachtpercentage', 5_000);
  await zetParameter(beheer, 'draagkrachtperiode', 12);
  await zetParameter(beheer, 'drempelbedrag toepassen', 0);
}

async function zetParameter(beheer: Kysely<Schema>, naam: Parameternaam, waarde: number): Promise<void> {
  const RIJ = { naam, geldt_van: '2027-01-01' };
  const staat = await beheer
    .selectFrom('parameter')
    .select('id')
    .where('naam', '=', RIJ.naam)
    .where('geldt_van', '=', RIJ.geldt_van)
    .executeTakeFirst();
  if (staat !== undefined) return;
  await beheer
    .insertInto('parameter')
    .values({
      ...RIJ,
      niveau: PARAMETERS[naam].niveau,
      eenheid: PARAMETERS[naam].eenheid,
      waarde,
      geldt_tot_en_met: '2027-06-30',
      bron: PARAMETERS[naam].niveau === 'landelijk' ? 'B-076' : 'Beleid (synthetisch)',
    })
    .execute();
}

/** Een aanvraag van een verzonnen inwoner zonder BSN, met een besluit van de Raad, in een eigen team van Inkomen. */
export async function zetBijstandsaanvraagKlaar(
  trx: Transaction<Schema>,
  run: string,
  /** Een volgende aanvraag van dezelfde inwoner, in hetzelfde team. */
  volgende?: { readonly team: string; readonly persoon: string; readonly dag: string },
): Promise<{ readonly team: string; readonly aanvraag: string; readonly persoon: string }> {
  const [aanvraag, herkomst] = [`IA-${run}`, `h-${run}`];
  const team = volgende?.team ?? `inkomen-${run}`;
  const persoon = volgende?.persoon ?? `nora-${run}`;
  const dag = volgende?.dag ?? '2027-02-08';
  if (volgende === undefined) {
    await trx
      .insertInto('team')
      .values({ id: team, naam: `Proef Inkomen ${run}`, domein: 'inkomen' })
      .execute();
  }
  /* eslint-disable no-restricted-syntax -- testgegevens als beheerrol; de poort Personenopslag is voor de API zelf */
  await sql`insert into herkomst (id, soort) values (${herkomst}, 'brp')`.execute(trx);
  if (volgende === undefined) {
    await sql`insert into persoon (id, voornamen, achternaam, geboortedatum, gegevens_herkomst)
      values (${persoon}, 'Nora', 'Synthetisch', '1992-06-15', ${herkomst})`.execute(trx);
  }
  /* eslint-enable no-restricted-syntax */
  const ontvangen_op = `${dag}T09:15:00Z`;
  await trx
    .insertInto('inkomensaanvraag')
    .values({
      id: aanvraag,
      team,
      weg: 'portaal',
      kostensoort: 'eigen bijdrage rechtsbijstand',
      ontvangen_op,
      datum_van_ontvangst: dag,
      persoon,
      koppelgrond: 'gelijk BSN',
      koppelherkomst: herkomst,
      buiten_de_route: [],
      instemming_portaal_op: null,
    })
    .execute();
  const vastgelegd = {
    aanvraag,
    bekend_op: dag,
    vervangt: null,
    herkomst: 'inwoner',
    vastgelegd_door: persoon,
    vastgelegd_op: ontvangen_op,
  };
  const leeg = { bedrag: null, getoonde_grens: null, leefvorm: null };
  await trx
    .insertInto('inkomensfeit')
    .values([
      { ...vastgelegd, ...leeg, volgnummer: 1, soort: 'inkomen', bedrag: 144_805, geldt_vanaf: '2027-01-01' },
      { ...vastgelegd, ...leeg, volgnummer: 2, soort: 'vermogen', getoonde_grens: 826_500, geldt_vanaf: dag },
      { ...vastgelegd, ...leeg, volgnummer: 3, soort: 'leefvorm', leefvorm: 'alleen', geldt_vanaf: dag },
    ])
    .execute();
  await trx
    .insertInto('inkomensdocument')
    .values({
      id: `ID-${run}`,
      aanvraag,
      soort: 'besluit van de Raad',
      mediatype: 'application/pdf',
      grootte: 10,
      sha256: '0'.repeat(64),
      objectsleutel: `ID-${run}`,
      objectversie: 'v1',
      herkomst: 'inwoner',
      toegevoegd_door: persoon,
      toegevoegd_op: ontvangen_op,
    })
    .execute();
  return { team, aanvraag, persoon };
}

/** Een verzonnen partner zonder BSN bij een aanvraag (R-098). Geeft het nummer van de persoon; met `persoon` een inwoner die er al is. */
export async function zetPartner(trx: Transaction<Schema>, aanvraag: string, persoon?: string): Promise<string> {
  const [run, wie] = [randomUUID(), persoon ?? `sam-${randomUUID()}`];
  /* eslint-disable no-restricted-syntax -- testgegevens als beheerrol; de poort Personenopslag is voor de API zelf */
  await sql`insert into herkomst (id, soort) values (${`h-${run}`}, 'invoer')`.execute(trx);
  if (persoon === undefined) {
    await sql`insert into persoon (id, voornamen, achternaam, geboortedatum, gegevens_herkomst)
      values (${wie}, 'Sam', 'Synthetisch', '1990-03-02', ${`h-${run}`})`.execute(trx);
  }
  /* eslint-enable no-restricted-syntax */
  await trx
    .insertInto('inkomenspartner')
    .values({ aanvraag, persoon: wie, koppelgrond: 'gelijk BSN', koppelherkomst: `h-${run}` })
    .execute();
  return wie;
}

/** Het rekeningnummer dat de inwoner bij de aanvraag opgaf. Zonder is een toekenning niet aan te bieden (R-097). */
export async function zetRekeningnummer(trx: Transaction<Schema>, aanvraag: string, persoon: string): Promise<void> {
  await trx
    .insertInto('inkomensrekening')
    .values({
      aanvraag,
      volgnummer: 1,
      rekeningnummer: 'NL91ABNA0417164300',
      herkomst: 'inwoner',
      vastgelegd_door: persoon,
      vastgelegd_op: '2027-02-08T09:15:00Z',
    })
    .execute();
}

/**
 * Het besluit van de Raad als vierde feit: € 301,00. Doe dit vóór `zetInkomensbesluit` als de test ook de kop van de zaak leest: dan legt die de hele berekening
 * vast, met de feiten en parameters waarop ze rust.
 */
export async function zetEigenBijdrage(trx: Transaction<Schema>, aanvraag: string): Promise<void> {
  const eigenBijdrage = { aanvraag, volgnummer: 4 };
  await zetBedragenEnBeleid(trx);
  await trx
    .insertInto('inkomensfeit')
    .values({
      ...eigenBijdrage,
      soort: 'eigen bijdrage',
      bedrag: 30_100,
      getoonde_grens: null,
      leefvorm: null,
      geldt_vanaf: '2027-02-01',
      bekend_op: '2027-02-08',
      vervangt: null,
      herkomst: 'medewerker',
      vastgelegd_door: 'u-ivo',
      vastgelegd_op: '2027-02-08T10:00:00Z',
    })
    .execute();
  await trx
    .insertInto('inkomensraadsbesluit')
    .values({
      ...eigenBijdrage,
      kenmerk: 'SYN-1',
      datum: '2027-02-01',
      toevoeging: 'gewone toevoeging',
      verlaging: false,
      ontvangen_door_advocaat: '2027-02-01',
    })
    .execute();
}

/** Wanneer het besluit van `zetInkomensbesluit` is vastgesteld: 22 februari 2027. */
export const BESLOTEN_OP = '2027-02-22T10:00:00Z';

/** Een aanvraag met een berekening en een vastgesteld besluit; zonder `bedrag` een afwijzing. */
export async function zetInkomensbesluit(
  trx: Transaction<Schema>,
  aanvraag: string,
  bedrag: number | null = null,
): Promise<void> {
  const kern = { soort: bedrag === null ? 'afwijzing' : 'toekenning', bedrag };
  const vast = { aanvraag, actor: 'u-ivo', tijdstip: BESLOTEN_OP };
  const feiten = await trx
    .selectFrom('inkomensfeit')
    .select(['volgnummer', 'soort'])
    .where('aanvraag', '=', aanvraag)
    .orderBy('volgnummer')
    .execute();
  await trx
    .insertInto('inkomensbeoordeling')
    .values({
      ...vast,
      versie: 1,
      kosten_toelichting: '',
      noodzaak_toelichting: '',
      omstandigheden_toelichting: '',
      uitzondering_toelichting: '',
    })
    .execute();
  await trx
    .insertInto('inkomensberekening')
    .values({
      ...vast,
      volgnummer: 1,
      regels: '2027-01-01, uitgave 1',
      eerdere_kosten: null,
      eerdere_kosten_herkomst: null,
      uit_vermogen: 0,
      vrijgesteld_inkomen_tienduizendsten: 0,
      inkomen_daarboven_tienduizendsten: 0,
      uit_inkomen_voor_afronden: '37404',
      uit_inkomen: 37_404,
      draagkracht: 37_404,
      draagkracht_nog_over: 37_404,
      zelf_te_dragen: 10_500,
      bijstand: bedrag ?? 0,
      drempel: 'niet toegepast',
      drempelbedrag: null,
    })
    .execute();
  if (feiten.some((f) => f.soort === 'eigen bijdrage')) {
    const berekening = { aanvraag, berekening: 1 };
    await trx
      .insertInto('inkomensberekening_feit')
      .values(feiten.filter((f) => f.soort !== 'leefvorm').map((f) => ({ ...berekening, feit: f.volgnummer })))
      .execute();
    const parameters = await trx
      .selectFrom('parameter')
      .select('id')
      .where('geldt_van', '=', '2027-01-01')
      .where('naam', 'not like', '% gehuwden')
      .execute();
    await trx
      .insertInto('inkomensberekening_parameter')
      .values(parameters.map((p) => ({ ...berekening, parameter: p.id })))
      .execute();
  }
  const versie = { ...vast, volgnummer: 1, versie: 1 };
  await trx
    .insertInto('inkomensbesluitconcept')
    .values({
      ...versie,
      ...kern,
      grond: bedrag === null ? 'draagkracht' : null,
      beoordeling: 1,
      berekening: 1,
      feit: feiten.at(-1)?.volgnummer ?? 3,
      weigert_om_drempel: null,
      afwijking_reden: null,
      motivering: 'Synthetisch',
    })
    .execute();
  await trx
    .insertInto('inkomensaanbieding')
    .values({ ...versie, functie: 'Synthetisch', mandaatbesluit: 'Synthetisch' })
    .execute();
  await trx
    .insertInto('inkomensbesluit')
    .values({
      aanvraag,
      volgnummer: 1,
      vorig: null,
      versie: 1,
      ...kern,
      // Een nummer dat de reeks niet geeft.
      kenmerk: `B-1999-${String(Math.trunc(Math.random() * 1e12)).padStart(12, '0')}`,
      dagtekening: '2027-02-22',
      tekst: JSON.stringify({ kern }),
      vastgesteld_door: 'u-ines',
      vastgesteld_op: BESLOTEN_OP,
      programmaversie: 'proef',
      rol: 'inkomensbesluitvormer',
    })
    .execute();
}

/**
 * Alleen in een transactie die teruggaat, zonder aanvragen: de migraties 0093 en 0138 weigeren terug te gaan zolang hun namen er zijn. Een andere test kan een
 * aanvraagtermijn hebben laten goedkeuren (R-080 van wmo-melding), en de bedragen voor een stel staan er altijd (R-099).
 */
export async function haalNieuweParametersWeg(trx: Transaction<Schema>): Promise<void> {
  await sql`alter table parameter disable trigger user`.execute(trx);
  await sql`delete from parameter where naam = 'aanvraagtermijn' or naam like '% gehuwden'`.execute(trx);
  await sql`alter table parameter enable trigger user`.execute(trx);
}

/**
 * Alleen in een transactie die teruggaat: een migratie onder die van Inkomen kan pas terug als er niets van Inkomen meer is, ook geen team en geen
 * auditregel.
 */
export async function maakInkomenLeeg(trx: Transaction<Schema>): Promise<void> {
  await sql`truncate inkomensaanvraag, draagkrachtperiode, betaalopdracht cascade`.execute(trx);
  await haalNieuweParametersWeg(trx);
  await trx.updateTable('gemeente_instelling').set({ inkomensteam: null }).execute();
  await sql`delete from teamlid where team in (select id from team where domein = 'inkomen')`.execute(trx);
  await sql`delete from team where domein = 'inkomen'`.execute(trx);
  await sql`delete from audit where objecttype like 'inkomen%'`.execute(trx);
}

/** Een toekenning van € 196,00 (V-I1), vastgesteld door u-ines en per post bekendgemaakt. */
export async function zetToekenningBekend(
  trx: Transaction<Schema>,
  aanvraag: string,
  { bekend = true }: { readonly bekend?: boolean } = {},
): Promise<void> {
  await zetInkomensbesluit(trx, aanvraag, 19_600);
  if (!bekend) return;
  await trx
    .insertInto('inkomensbekendmaking')
    .values({
      aanvraag,
      volgnummer: 1,
      kanaal: 'post',
      bekendgemaakt_op: '2027-02-22',
      bezwaar_tot: '2027-04-05',
      actor: 'u-ivo',
      tijdstip: BESLOTEN_OP,
    })
    .execute();
}

/** Een bekendgemaakte toekenning met een betaalopdracht, vrijgegeven tenzij anders gevraagd. Geeft het kenmerk. Het rekeningnummer staat in de documentatie van IBAN. */
export async function zetBetaalopdrachtKlaar(
  trx: Transaction<Schema>,
  aanvraag: string,
  { vrijgegeven = true }: { readonly vrijgegeven?: boolean } = {},
): Promise<string> {
  const [kenmerk, rekeningnummer] = [randomUUID().replaceAll('-', ''), 'NL91ABNA0417164300'];
  await trx
    .insertInto('inkomensrekening')
    .values({
      aanvraag,
      volgnummer: 1,
      rekeningnummer,
      herkomst: 'inwoner',
      vastgelegd_door: 'p-nora',
      vastgelegd_op: BESLOTEN_OP,
    })
    .execute();
  await zetToekenningBekend(trx, aanvraag);
  const opdracht = { kenmerk, aanvraag, besluit: 1, bedrag: 19_600, naam: 'Nora Synthetisch', actor: 'u-ines' };
  await trx
    .insertInto('betaalopdracht')
    .values({ ...opdracht, klaargezet_op: BESLOTEN_OP })
    .execute();
  await trx
    .insertInto('betaalrekening')
    .values({ kenmerk, volgnummer: 1, rekeningnummer, actor: 'u-ines', tijdstip: BESLOTEN_OP })
    .execute();
  if (vrijgegeven) {
    await trx
      .insertInto('betaalvrijgave')
      .values({ kenmerk, rekening: 1, actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: BESLOTEN_OP })
      .execute();
  }
  return kenmerk;
}

/**
 * Haalt weg wat `zetBetaalopdrachtKlaar` vastlegde, voor een test die niet in één transactie past: een andere test rekent elke bewaarde berekening na, en deze
 * heeft geen parameters. De aanvraag zelf blijft staan.
 */
export async function haalBetaalopdrachtWeg(trx: Transaction<Schema>, kenmerk: string): Promise<void> {
  const { aanvraag } = await trx
    .selectFrom('betaalopdracht')
    .select('aanvraag')
    .where('kenmerk', '=', kenmerk)
    .executeTakeFirstOrThrow();
  // Ook een opdracht die deze verving.
  const alle = trx.selectFrom('betaalopdracht').select('kenmerk').where('aanvraag', '=', aanvraag);
  await trx.deleteFrom('gevonden_betaling_uitkomst').where('kenmerk', 'in', alle).execute();
  await trx.deleteFrom('gevonden_betaling').where('kenmerk', 'in', alle).execute();
  for (const tabel of [
    'betaling_nagegaan',
    'betaalvergelijking',
    'betaalafhandeling',
    'betaalbeslissing',
    'betaalantwoord',
    'betaalpoging',
    'betaalvrijgave',
    'betaalrekening',
  ] as const)
    await trx.deleteFrom(tabel).where('kenmerk', 'in', alle).execute();
  await trx.deleteFrom('betaalopdracht').where('aanvraag', '=', aanvraag).execute();
  for (const tabel of [
    'inkomenssluiting',
    'inkomensstukafhandeling',
    'inkomensafhandeling',
    'inkomensbekendmaking_verbetering',
    'inkomensbekendmaking',
    'inkomensbesluit',
    'inkomensaanbieding',
    'inkomensbesluitconcept',
    'inkomensberekening_feit',
    'inkomensberekening_parameter',
    'inkomensberekening',
    'inkomensbeoordeling',
  ] as const)
    await trx.deleteFrom(tabel).where('aanvraag', '=', aanvraag).execute();
}

/** De drie bewaartermijnen van Inkomen, zoals in het voorbeeld van het inrichtingsbestand (R-071; B-052). Alleen in een transactie die teruggaat. */
/** Een stuk van de inwoner; de inhoud staat nergens. Geeft het nummer. */
export async function zetInkomensstuk(
  trx: Transaction<Schema>,
  aanvraag: string,
  toegevoegdOp: string,
  soort: Inkomensdocumentsoort = 'besluit van de Raad',
): Promise<string> {
  const id = `ID-${randomUUID()}`;
  await trx
    .insertInto('inkomensdocument')
    .values({
      id,
      aanvraag,
      soort,
      mediatype: 'application/pdf',
      grootte: 9,
      sha256: '0'.repeat(64),
      objectsleutel: id,
      objectversie: 'v1',
      herkomst: 'inwoner',
      toegevoegd_door: 'p-nora',
      toegevoegd_op: toegevoegdOp,
    })
    .execute();
  return id;
}

export async function zetBewaartermijnen(trx: Transaction<Schema>): Promise<void> {
  const rij = (nummer: string, resultaat: string, jaren: number | null, weken: number | null) => ({
    nummer,
    omschrijving: 'Synthetisch',
    bewaartermijn_jaren: jaren,
    bewaartermijn_weken: weken,
    grondslag: `Selectielijst gemeenten 2020, ${nummer}`,
    resultaat,
    domein: 'inkomen',
  });
  await trx
    .insertInto('bewaarcategorie')
    .values([rij('8.1', 'verstrekt', 10, null), rij('8.2', 'afgewezen', 5, null), rij('8.4.1', 'afgebroken', null, 6)])
    .execute();
}

/**
 * De auditregels die deze actoren schreven, of die over dit object gaan, en die "Wie zag mijn gegevens" bij geen van deze inwoners vindt (R-072, V-I36). Leeg als het
 * klopt. Zo hoort bij elke handeling die een andere test doet ook de controle dat de inwoner haar ziet. Een geweigerde of bezette poging telt niet mee: die staat
 * nooit in de lijst, en ze kan een nummer noemen dat niet bestaat.
 */
export async function nietInDeLijst(
  beheer: Kysely<Schema>,
  inkomen: GemeenteDatabases,
  gemeente: GemeenteId,
  personen: readonly string[],
  wat: { readonly actoren: readonly string[] } | { readonly object: string },
): Promise<string[]> {
  const sleutel = (r: { actor: string; handeling: string; objecttype: string; tijdstip: string }) =>
    `${r.tijdstip} ${r.actor} ${r.handeling} ${r.objecttype}`;
  const rijen = await beheer
    .selectFrom('audit')
    .select(['actor', 'handeling', 'objecttype', 'tijdstip'])
    .where('objecttype', 'like', 'inkomen%')
    .where('objecttype', 'not in', Object.keys(NIET_IN_DE_LIJST))
    .where((e) => ('object' in wat ? e('object_id', '=', wat.object) : e('actor', 'in', [...wat.actoren])))
    .execute();
  const gevonden = new Set<string>();
  for (const persoon of new Set(personen)) {
    const sporen = await new InkomensOpslag(inkomen).binnen(gemeente, (opslag) => opslag.sporenVan(persoon));
    for (const spoor of sporen) gevonden.add(sleutel(spoor));
  }
  return rijen
    .filter((r) => r.handeling === 'stand geweigerd' || !/ (geweigerd|bezet)$/.test(r.handeling))
    .map((r) => sleutel({ ...r, tijdstip: new Date(r.tijdstip).toISOString() }))
    .filter((regel) => !gevonden.has(regel));
}
