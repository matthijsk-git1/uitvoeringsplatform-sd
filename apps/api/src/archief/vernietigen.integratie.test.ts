import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migraties } from '../database/migraties/index.js';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie, leesVernietigerConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { nuAlsTijdstip } from '../klok.js';
import { leesObjectopslagBeheer, leesObjectopslagConfiguratie } from '../objectopslag/configuratie.js';
import { Objectopslag } from '../objectopslag/objectopslag.js';
import { Objectvernietiger } from '../objectopslag/objectvernietiger.js';
import type { Medewerker } from '../wmo-melding/application/poorten.js';
import { ObjectWachtrij } from './adapters/database/object-wachtrij.js';
import { GAAT_MEE_MET_PERSOON, PERSONEN_PER_DOMEIN } from './adapters/database/persoon-in-gebruik.js';
import { VernietigOpslag, verwijderZaakMetPersonen } from './adapters/database/vernietig-opslag.js';
import { VernietigingslijstOpslag } from './adapters/database/vernietigingslijst-opslag.js';
import { ObjectenOpruimen, type Objectverwijderaar } from './application/objecten-opruimen.js';
import { Vernietigen } from './application/vernietigen.js';
import { VernietigingOordelen } from './application/vernietigingslijst.js';

// Vernietigen (R-036; ADR-0041, opties 3A en 4A; migraties 0038 en 0039) tegen de echte database, met de rol
// vernietiger_<gemeente>. Het commando toetst op de echte klok: de zaken hier zijn daarom bekendgemaakt in 2011, zodat
// ze vandaag voorbij hun vijftien jaar zijn. De beheerrol zet de zaak en haar auditregels met een vast tijdstip neer;
// het akkoord geeft de teamleider via de use case, als de app-rol. Elke ronde noemt haar eigen zaken (`zaken`): zo
// raakt deze test geen zaak van een andere test in dezelfde database (LES-0011). Alle gegevens zijn synthetisch; de
// personen hebben geen BSN.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-VN-${run}`;
const SYSTEEM = 'uitvoeringsplatform sociaal domein (integratietest)';
// De stand van het schema in de verklaring is de laatste migratie; zo hoeft deze test niet mee bij elke nieuwe.
const laatsteMigratie = Object.keys(await migraties.getMigrations())
  .sort()
  .at(-1);

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const namen = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', namen);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', namen);

function alsBeheerder(gemeente: GemeenteId): Kysely<Schema> {
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === gemeente);
  if (!verbinding) throw new Error(`Geen verbinding voor ${gemeente}`);
  return maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    gemeente,
  );
}

const TEAM = id('team');
const tara: Medewerker = { id: id('tara'), gemeente: vlietdorp, rollen: ['teamleider'] };
const OP = '2011-02-15T10:00:00.000Z';

let appDatabases: GemeenteDatabases;
let vernietigerDatabases: GemeenteDatabases;
let vd: Kysely<Schema>;
let hs: Kysely<Schema>;
let teller = 0;

beforeAll(async () => {
  appDatabases = new GemeenteDatabases(configuratie);
  vernietigerDatabases = new GemeenteDatabases(leesVernietigerConfiguratie(process.env));
  vd = alsBeheerder(vlietdorp);
  hs = alsBeheerder(heuvelstad);
  for (const db of [vd, hs]) {
    await db.insertInto('team').values({ id: TEAM, naam: 'Team Vernietigen' }).execute();
    await db.insertInto('teamlid').values({ team: TEAM, medewerker: tara.id, rol: 'teamleider' }).execute();
  }
});

afterAll(async () => {
  await vd?.destroy();
  await hs?.destroy();
  await appDatabases?.onModuleDestroy();
  await vernietigerDatabases?.onModuleDestroy();
});

const vernietigen = () => new Vernietigen(new VernietigOpslag(vernietigerDatabases), () => nuAlsTijdstip(), SYSTEEM);
const geefAkkoord = (melding: string, door: Medewerker = tara) =>
  new VernietigingOordelen(new VernietigingslijstOpslag(appDatabases), () => nuAlsTijdstip()).geefAkkoord(
    door,
    melding,
  );

async function audit(
  db: Kysely<Schema>,
  gemeente: GemeenteId,
  tijdstip: string,
  handeling: string,
  objecttype: string,
  objectId: string,
): Promise<void> {
  await sql`
    insert into audit (tijdstip, gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values (${tijdstip}, ${gemeente}, ${id('actor')}, 'medewerker', ${handeling}, ${objecttype}, ${objectId},
      'besluit nemen')`.execute(db);
}

/** Een persoon zonder BSN, met een eigen herkomst. */
async function maakPersoon(db: Kysely<Schema> = vd): Promise<{ persoon: string; herkomst: string }> {
  teller += 1;
  const persoon = id(`P-${teller}`);
  const herkomst = id(`H-${teller}`);
  await sql`insert into herkomst (id, soort, tijdstip) values (${herkomst}, 'invoer', ${OP})`.execute(db);
  await db
    .insertInto('persoon')
    .values({ id: persoon, voornamen: 'Synthetisch', achternaam: 'Persoon', gegevens_herkomst: herkomst })
    .execute();
  return { persoon, herkomst };
}

interface Zaak {
  melding: string;
  aanvraag: string;
  verslag: string;
  document: string;
  objectsleutel: string;
  toewijzing: string;
  uitgaandBericht: string;
  koppelherkomst: string;
}

/** Een afgeronde zaak met een toekenning die op 2011-02-15 is bekendgemaakt, zonder iets eromheen. */
async function maakKaleZaak(db: Kysely<Schema> = vd, gemeente: GemeenteId = vlietdorp, vast?: string): Promise<Zaak> {
  teller += 1;
  const n = teller;
  const melding = vast ?? id(`M-${n}`);
  const aanvraag = id(`A-${n}`);
  await db
    .insertInto('melding')
    .values({
      id: melding,
      meldingsdatum: '2011-01-11',
      toegewezen_aan: id('C-15'),
      status: 'afgerond',
      team: TEAM,
      hulpvraag: 'Synthetische hulpvraag',
    })
    .execute();
  await db
    .insertInto('aanvraag')
    .values({
      id: aanvraag,
      melding,
      voorziening: 'begeleiding',
      aanvraagdatum: '2011-02-08',
      weg: 'portaal',
      ontvangen_op: '2011-02-08T09:15:00.000Z',
      geregistreerd_op: null,
      geregistreerd_door: null,
    })
    .execute();
  await db
    .insertInto('conceptbeschikking')
    .values({ aanvraag, volgnummer: 1, opgeslagen_door: id('C-15'), opgeslagen_op: OP })
    .execute();
  await db
    .insertInto('aanbieding')
    .values({ aanvraag, volgnummer: 1, aangeboden_door: id('C-15'), aangeboden_op: OP })
    .execute();
  await db
    .insertInto('beschikking')
    .values({
      aanvraag,
      volgnummer: 1,
      inhoud: JSON.stringify({ synthetisch: true }),
      sjabloonversie: 'test',
      toets: 'nooit',
      dagtekening: '2011-02-15',
      bekendgemaakt_op: OP,
      vastgesteld_door: id('T-1'),
    })
    .execute();
  await audit(db, gemeente, '2011-01-11T08:00:00.000Z', 'melding indienen', 'melding', melding);
  await audit(db, gemeente, OP, 'vaststellen', 'beschikking', aanvraag);
  return {
    melding,
    aanvraag,
    verslag: id(`V-${n}`),
    document: id(`D-${n}`),
    objectsleutel: id(`sleutel-${n}`),
    toewijzing: id(`TW-${n}`),
    uitgaandBericht: id(`UB-${n}`),
    koppelherkomst: id(`KH-${n}`),
  };
}

/**
 * Dezelfde zaak met alles wat erbij kan horen: de cliënt, taken, het verslag met een reactie en een afgehandeld
 * correctieverzoek, een vrijgegeven document, berichten met een kennisgeving, de toets, de toewijzing aan de
 * aanbieder met een bericht, een poging en een retourbericht, en een aanwijzing voor de nagebootste keten.
 */
async function maakVolleZaak(persoon: string): Promise<Zaak> {
  const z = await maakKaleZaak();
  const { melding, aanvraag, verslag } = z;
  const n = teller;
  const k = (naam: string) => id(`${naam}-${n}`);

  await sql`insert into herkomst (id, soort, tijdstip) values (${z.koppelherkomst}, 'invoer', ${OP})`.execute(vd);
  await sql`insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst)
    values (${melding}, ${persoon}, 'cliënt', 'zonder BSN', ${z.koppelherkomst})`.execute(vd);
  await sql`insert into toewijzing (melding, consulent, tijdstip, soort, reden, actor)
    values (${melding}, ${id('C-15')}, ${OP}, 'herverdelen', 'afwezig', ${tara.id})`.execute(vd);
  await sql`insert into signaal (melding, team, reden, tijdstip)
    values (${melding}, ${TEAM}, 'wijk onbekend', ${OP})`.execute(vd);

  await sql`insert into verslag (id, melding) values (${verslag}, ${melding})`.execute(vd);
  await sql`insert into verslagconcept (verslag, bijgewerkt, bijgewerkt_door)
    values (${verslag}, ${OP}, ${id('C-15')})`.execute(vd);
  await sql`insert into conceptonderwerp (verslag, letter, inhoud) values (${verslag}, 'a', 'Synthetisch')`.execute(vd);
  await sql`insert into verslagversie (verslag, versie, verstrekt_op, verstrekt_aan, verstrekt_door)
    values (${verslag}, 1, ${OP}, ${persoon}, ${id('C-15')}), (${verslag}, 2, ${OP}, ${persoon}, ${id('C-15')})`.execute(
    vd,
  );
  await sql`insert into versieonderwerp (verslag, versie, letter, inhoud)
    values (${verslag}, 1, 'a', 'Synthetisch'), (${verslag}, 2, 'a', 'Synthetisch, verbeterd')`.execute(vd);
  await sql`insert into reactie (verslag, versie, persoon, tijdstip, over_verslag, over_oplossing, over_aanvraag)
    values (${verslag}, 1, ${persoon}, ${OP}, 'klopt niet', 'eens', 'wil aanvragen')`.execute(vd);
  await sql`insert into correctieverzoek (id, verslag, versie, persoon, tekst, ingediend_op)
    values (${k('CV')}, ${verslag}, 1, ${persoon}, 'Synthetisch verzoek', ${OP})`.execute(vd);
  await sql`insert into correctieafhandeling (correctieverzoek, verslag, uitkomst, nieuwe_versie, afgehandeld_door, tijdstip)
    values (${k('CV')}, ${verslag}, 'verwerkt', 2, ${id('C-15')}, ${OP})`.execute(vd);

  await sql`insert into document (id, melding, soort, herkomst, onderwerp, mediatype, grootte, sha256, objectsleutel,
      objectversie, toegevoegd_door, toegevoegd_op)
    values (${z.document}, ${melding}, 'offerte', 'consulent', 'Synthetische offerte', 'application/pdf', 10,
      ${'a'.repeat(64)}, ${z.objectsleutel}, 'v1', ${id('C-15')}, ${OP})`.execute(vd);
  await sql`insert into documentvrijgave (document, vrijgegeven_door, tijdstip)
    values (${z.document}, ${id('C-15')}, ${OP})`.execute(vd);

  await sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, onderzoek_tot, plan_tot)
    values (${k('B-ontvangst')}, ${persoon}, ${melding}, 'ontvangstbevestiging', '{}', ${OP}, '2011-02-22',
      '2011-01-18')`.execute(vd);
  await sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, verslag, versie)
    values (${k('B-verslag')}, ${persoon}, ${melding}, 'verslag', '{}', ${OP}, ${verslag}, 2)`.execute(vd);
  await sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, bezwaar_tot)
    values (${k('B-besluit')}, ${persoon}, ${melding}, 'beschikking', '{}', ${OP}, '2011-03-29')`.execute(vd);
  await sql`insert into kennisgevingvoorkeur (id, persoon, adres, wil_kennisgeving, tijdstip)
    values (${k('KV')}, ${persoon}, 'synthetisch@uitvoeringsplatform.example', true, ${OP})`.execute(vd);
  await sql`insert into kennisgevingverzending (bericht, tijdstip, uitkomst, voorkeur)
    values (${k('B-ontvangst')}, ${OP}, 'verstuurd', ${k('KV')})`.execute(vd);
  await sql`insert into kennisgeving_opnieuw_instellen (persoon, voorkeur, bericht, tijdstip)
    values (${persoon}, ${k('KV')}, ${k('B-besluit')}, ${OP})`.execute(vd);
  await sql`insert into instemming_portaal (persoon, tijdstip, herkomst)
    values (${persoon}, ${OP}, 'melden in het portaal')`.execute(vd);

  await sql`insert into toets (aanvraag, volgnummer, uitkomst, getoetst_door, getoetst_op)
    values (${aanvraag}, 1, 'goedgekeurd', ${id('T-1')}, ${OP})`.execute(vd);
  await sql`update beschikking set kanaal = 'post', vastgesteld_op = bekendgemaakt_op, bekendgemaakt_op = null
    where aanvraag = ${aanvraag}`.execute(vd);
  await sql`insert into beschikking_verzending (aanvraag, verzonden_op, actor, tijdstip)
    values (${aanvraag}, '2011-02-15', ${id('C-15')}, ${OP})`.execute(vd);
  // Een besluit én een intrekking bestaat niet echt (R-048); hier alleen om elke tabel van een zaak te vullen.
  await sql`insert into aanvraagintrekking (aanvraag, ingetrokken_op, weg, actor, tijdstip)
    values (${aanvraag}, '2011-02-15', 'brief', ${id('C-15')}, ${OP})`.execute(vd);
  await sql`insert into reactieverzoek (aanvraag, volgnummer, afwijking, gevraagd_op, uiterlijk, kanaal, actor, tijdstip)
    values (${aanvraag}, 1, 'Synthetische afwijking', '2011-02-15', '2011-02-22', 'post', ${id('C-15')}, ${OP})`.execute(
    vd,
  );
  await sql`insert into reactie_op_verzoek (aanvraag, volgnummer, gereageerd_op, weg, inhoud, actor, tijdstip)
    values (${aanvraag}, 1, '2011-02-15', 'balie', 'Synthetische reactie', ${id('C-15')}, ${OP})`.execute(vd);
  await sql`insert into beslisuitstel (aanvraag, volgnummer, ingestemd_op, weg, eerste_dag, laatste_dag, actor, tijdstip)
    values (${aanvraag}, 1, '2011-02-15', 'brief', '2011-02-15', '2011-02-16', ${id('C-15')}, ${OP})`.execute(vd);
  await sql`insert into aanvulverzoek (aanvraag, stukken, gevraagd_op, uiterlijk, kanaal, actor, tijdstip)
    values (${aanvraag}, array['Synthetische offerte'], (${OP}::timestamptz at time zone 'Europe/Amsterdam')::date, '2011-12-31', 'post', ${id('C-15')}, ${OP})`.execute(
    vd,
  );
  await sql`insert into aanvulontvangst (aanvraag, stuk, ontvangen_op, weg, actor, tijdstip)
    values (${aanvraag}, 1, '2011-02-15', 'balie', ${id('C-15')}, ${OP})`.execute(vd);
  await sql`insert into doorsturing (melding, soort, naar, doorgestuurd_op, reden, actor, tijdstip)
    values (${melding}, 'andere gemeente', 'Gemeente Heuvelstad', '2011-02-15', 'Synthetische reden', ${id('C-15')}, ${OP})`.execute(
    vd,
  );
  await sql`insert into zaaksluiting (melding, volgnummer, handeling, reden, actor, tijdstip)
    values (${melding}, 1, 'gesloten', 'overleden', ${id('C-15')}, ${OP}), (${melding}, 2, 'heropend', null, ${id('C-15')}, ${OP})`.execute(
    vd,
  );
  await sql`insert into nagebootste_keten_aanwijzing (aanvraag, gedrag) values (${aanvraag}, 'afkeuren')`.execute(vd);
  await sql`insert into toewijzing_aanbieder (id, aanvraag, melding, toewijzingsnummer, aanbieder, categorie, code,
      toegewezen_op, ingangsdatum, einddatum, omvang_volume, omvang_eenheid, omvang_frequentie)
    values (${z.toewijzing}, ${aanvraag}, ${melding}, nextval('toewijzingsnummer_reeks'),
      (select a.id from aanbieder a order by a.id limit 1), '02', '02A01', ${OP}, '2011-03-01', '2011-12-31', 2,
      'uur', 'per week')`.execute(vd);
  await sql`insert into uitgaand_bericht (id, toewijzing, soort, identificatie, dagtekening, aanleiding, inhoud, gemaakt_op)
    values (${z.uitgaandBericht}, ${z.toewijzing}, 'WMO301', nextval('berichtidentificatie_reeks')::text, '2011-02-15',
      'bekendmaking', '<synthetisch/>', ${OP})`.execute(vd);
  await sql`insert into verzendpoging (bericht, volgnummer, tijdstip, uitkomst)
    values (${z.uitgaandBericht}, 1, ${OP}, 'aangenomen')`.execute(vd);
  await sql`insert into retourbericht (bericht, uitkomst, retourcodes, identificatie_retour, dagtekening_retour, ontvangen_op)
    values (${z.uitgaandBericht}, 'afgekeurd', '{0001}', 'R-1', '2011-02-15', ${OP})`.execute(vd);

  await sql`insert into taak (id, soort, melding) values (${k('T-over')}, 'overdracht', ${melding})`.execute(vd);
  await sql`insert into taakafhandeling (taak, afgehandeld_door, tijdstip)
    values (${k('T-over')}, ${id('C-15')}, ${OP})`.execute(vd);
  await sql`insert into taak (id, soort, melding, correctieverzoek)
    values (${k('T-cv')}, 'correctieverzoek', ${melding}, ${k('CV')})`.execute(vd);
  await sql`insert into taak (id, soort, melding, uitgaand_bericht, aanleiding)
    values (${k('T-retour')}, 'retourbericht', ${melding}, ${z.uitgaandBericht}, 'afgekeurd')`.execute(vd);
  await sql`insert into taakafhandeling (taak, afgehandeld_door, tijdstip, reden)
    values (${k('T-retour')}, ${id('C-15')}, ${OP}, 'Synthetische reden')`.execute(vd);

  // Elk onderdeel met een eigen auditregel in 2011, zodat de laatste wijziging 2011-02-15 blijft.
  for (const [objecttype, object] of [
    ['verslag', verslag],
    ['document', z.document],
    ['taak', k('T-over')],
    ['aanvraag', aanvraag],
    ['toewijzing', z.toewijzing],
    ['uitgaand bericht', z.uitgaandBericht],
    ['correctieverzoek', k('CV')],
    ['bericht', k('B-besluit')],
  ] as const) {
    await audit(vd, vlietdorp, OP, 'vastleggen', objecttype, object);
  }
  return z;
}

/** Hoeveel rijen er in elke tabel van het schema nog naar de zaak of naar de persoon wijzen. */
async function rijenVan(z: Zaak, persoon: string): Promise<Record<string, number>> {
  const { rows } = await sql<{ tabel: string; aantal: string }>`
    select 'melding' as tabel, count(*) as aantal from melding where id = ${z.melding}
    union all select 'betrokkenheid', count(*) from betrokkenheid where melding = ${z.melding}
    union all select 'toewijzing', count(*) from toewijzing where melding = ${z.melding}
    union all select 'signaal', count(*) from signaal where melding = ${z.melding}
    union all select 'verslag', count(*) from verslag where id = ${z.verslag}
    union all select 'verslagconcept', count(*) from verslagconcept where verslag = ${z.verslag}
    union all select 'conceptonderwerp', count(*) from conceptonderwerp where verslag = ${z.verslag}
    union all select 'verslagversie', count(*) from verslagversie where verslag = ${z.verslag}
    union all select 'versieonderwerp', count(*) from versieonderwerp where verslag = ${z.verslag}
    union all select 'reactie', count(*) from reactie where verslag = ${z.verslag}
    union all select 'correctieverzoek', count(*) from correctieverzoek where verslag = ${z.verslag}
    union all select 'correctieafhandeling', count(*) from correctieafhandeling where verslag = ${z.verslag}
    union all select 'document', count(*) from document where id = ${z.document}
    union all select 'documentvrijgave', count(*) from documentvrijgave where document = ${z.document}
    union all select 'bericht', count(*) from bericht where persoon = ${persoon}
    union all select 'kennisgevingverzending', count(*) from kennisgevingverzending kv
      join kennisgevingvoorkeur k on k.id = kv.voorkeur where k.persoon = ${persoon}
    union all select 'kennisgeving_opnieuw_instellen', count(*) from kennisgeving_opnieuw_instellen
      where persoon = ${persoon}
    union all select 'kennisgevingvoorkeur', count(*) from kennisgevingvoorkeur where persoon = ${persoon}
    union all select 'instemming_portaal', count(*) from instemming_portaal where persoon = ${persoon}
    union all select 'aanvraag', count(*) from aanvraag where id = ${z.aanvraag}
    union all select 'conceptbeschikking', count(*) from conceptbeschikking where aanvraag = ${z.aanvraag}
    union all select 'aanbieding', count(*) from aanbieding where aanvraag = ${z.aanvraag}
    union all select 'toets', count(*) from toets where aanvraag = ${z.aanvraag}
    union all select 'beschikking', count(*) from beschikking where aanvraag = ${z.aanvraag}
    union all select 'beschikking_verzending', count(*) from beschikking_verzending where aanvraag = ${z.aanvraag}
    union all select 'aanvraagintrekking', count(*) from aanvraagintrekking where aanvraag = ${z.aanvraag}
    union all select 'reactieverzoek', count(*) from reactieverzoek where aanvraag = ${z.aanvraag}
    union all select 'reactie_op_verzoek', count(*) from reactie_op_verzoek where aanvraag = ${z.aanvraag}
    union all select 'beslisuitstel', count(*) from beslisuitstel where aanvraag = ${z.aanvraag}
    union all select 'aanvulverzoek', count(*) from aanvulverzoek where aanvraag = ${z.aanvraag}
    union all select 'aanvulontvangst', count(*) from aanvulontvangst where aanvraag = ${z.aanvraag}
    union all select 'doorsturing', count(*) from doorsturing where melding = ${z.melding}
    union all select 'zaaksluiting', count(*) from zaaksluiting where melding = ${z.melding}
    union all select 'nagebootste_keten_aanwijzing', count(*) from nagebootste_keten_aanwijzing
      where aanvraag = ${z.aanvraag}
    union all select 'toewijzing_aanbieder', count(*) from toewijzing_aanbieder where id = ${z.toewijzing}
    union all select 'uitgaand_bericht', count(*) from uitgaand_bericht where id = ${z.uitgaandBericht}
    union all select 'verzendpoging', count(*) from verzendpoging where bericht = ${z.uitgaandBericht}
    union all select 'retourbericht', count(*) from retourbericht where bericht = ${z.uitgaandBericht}
    union all select 'taak', count(*) from taak where melding = ${z.melding}
    union all select 'taakafhandeling', count(*) from taakafhandeling ta
      where ta.taak like ${`%-${run}`} and not exists (select 1 from taak t where t.id = ta.taak)
    union all select 'persoon', count(*) from persoon where id = ${persoon}`.execute(vd);
  return Object.fromEntries(rows.map((r) => [r.tabel, Number(r.aantal)]));
}

const bestaat = async (db: Kysely<Schema>, melding: string) =>
  (await db.selectFrom('melding').select('id').where('id', '=', melding).executeTakeFirst()) !== undefined;

const auditVan = async (objectId: string) =>
  (
    await vd
      .selectFrom('audit')
      .select(['actor', 'actortype', 'handeling', 'objecttype', 'doel'])
      .where('object_id', '=', objectId)
      .orderBy('id')
      .execute()
  ).map(
    (r) =>
      `${r.actortype} ${r.handeling} op ${r.objecttype} (${r.doel})${r.actortype === 'beheer' ? ` door ${r.actor}` : ''}`,
  );

describe('de tabellen van een zaak (migratie 0039)', () => {
  it('elke tabel die naar een melding of een persoon verwijst, mag de vernietiger verwijderen', async () => {
    // De vreemde sleutels zijn `no action`: een tabel zonder het recht laat het vernietigen mislukken. Een contactmoment
    // is geen deel van een zaak (R-034): een persoon met een contactmoment blijft, dus die tabel hoort er niet bij. Ook de
    // tabellen van Jeugd en Inkomen niet: kent een van die twee de persoon, dan blijft hij (ADR-0042, optie 4A; R-046 van jeugd; R-071 van
    // inkomen).
    const { rows } = await sql<{ tabel: string }>`
      with recursive afhankelijk as (
        select c.conrelid as tabel from pg_constraint c
        where c.contype = 'f' and c.confrelid in ('melding'::regclass, 'persoon'::regclass)
        union
        select c.conrelid from pg_constraint c join afhankelijk a on c.confrelid = a.tabel
        where c.contype = 'f' and c.conrelid <> 'contactmoment'::regclass
      )
      select distinct a.tabel::regclass::text as tabel from afhankelijk a
      where a.tabel <> 'contactmoment'::regclass
        and a.tabel::regclass::text not like 'jeugd%'
        and a.tabel::regclass::text not like 'inkomen%'
        and a.tabel::regclass::text not like 'draagkracht%'
        and not has_table_privilege('vernietiger_vlietdorp', a.tabel, 'DELETE')
      order by 1`.execute(vd);

    expect(rows).toEqual([]);
  });

  it('elke kolom die naar een persoon verwijst, kijkt een domein na, of ze gaat met de persoon mee (ADR-0042)', async () => {
    // Een tabel die hier ontbreekt, houdt een persoon niet zichtbaar vast: dan mislukt het vernietigen op de sleutel.
    const { rows } = await sql<{ kolom: string }>`
      select c.conrelid::regclass::text || '.' || a.attname as kolom
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
      where c.contype = 'f' and c.confrelid = 'persoon'::regclass
      order by 1`.execute(vd);

    const bekend = [...Object.values(PERSONEN_PER_DOMEIN).flatMap((d) => d.verwijzingen), ...GAAT_MEE_MET_PERSOON];
    expect(rows.map((r) => r.kolom)).toEqual([...bekend].sort());
  });
});

describe('vernietigen tegen de database (R-036, ADR-0041)', () => {
  it('een volle zaak met akkoord gaat helemaal weg; de verklaring, het oordeel en de audit blijven (GC-186 en GC-188)', async () => {
    const { persoon, herkomst } = await maakPersoon();
    const zaak = await maakVolleZaak(persoon);
    const vooraf = await rijenVan(zaak, persoon);
    expect(Object.entries(vooraf).filter(([tabel, n]) => n === 0 && tabel !== 'taakafhandeling')).toEqual([]);
    await geefAkkoord(zaak.melding);
    const auditVooraf = await auditVan(zaak.melding);

    const verslag = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });

    expect(verslag).toEqual({
      gemeente: 'vlietdorp',
      uitgevoerd: true,
      vernietigd: [zaak.melding],
      geweigerd: [],
      bezet: [],
      uitgesteld: 0,
      documenten: 1,
      personen: 1,
    });
    const na = await rijenVan(zaak, persoon);
    expect(Object.entries(na).filter(([, n]) => n !== 0)).toEqual([]);
    const herkomsten = await vd
      .selectFrom('herkomst')
      .select('id')
      .where('id', 'in', [herkomst, zaak.koppelherkomst])
      .execute();
    expect(herkomsten).toEqual([]);

    const verklaringen = await vd
      .selectFrom('vernietigingsverklaring')
      .selectAll()
      .where('zaak', '=', zaak.melding)
      .execute();
    expect(verklaringen).toMatchObject([
      {
        zaak: zaak.melding,
        categorie: '8.1.1',
        omschrijving: 'Wmo-voorziening verstrekt',
        bewaartermijn_jaren: 15,
        grondslag: 'Wmo 2015 art. 5.3.4',
        laatste_wijziging: '2011-02-15',
        vroegste_dag: '2026-02-15',
        aanleiding: 'termijn verstreken',
        akkoord_door: tara.id,
        systeem: SYSTEEM,
        versie: laatsteMigratie,
        wijze: 'verwijderd uit de database en de objectopslag, met alle versies',
        aantal_documenten: 1,
        objecten_verwijderd_op: null,
      },
    ]);
    expect(await vd.selectFrom('te_vernietigen_object').selectAll().where('zaak', '=', zaak.melding).execute()).toEqual(
      [{ zaak: zaak.melding, objectsleutel: zaak.objectsleutel }],
    );
    expect(
      await vd.selectFrom('vernietigingsoordeel').select('oordeel').where('zaak', '=', zaak.melding).execute(),
    ).toEqual([{ oordeel: 'akkoord' }]);

    // GC-188: elke auditregel van de zaak staat er nog, en er is er één bij, van beheer.
    expect(await auditVan(zaak.melding)).toEqual([
      ...auditVooraf,
      'beheer vernietigen op melding (bewaartermijn bewaken) door vernietiger_vlietdorp',
    ]);
    expect(await auditVan(zaak.document)).toEqual(['medewerker vastleggen op document (besluit nemen)']);
  });

  it('zonder akkoord gaat er niets weg: één auditregel met de reden en geen verklaring (GC-184)', async () => {
    const zaak = await maakKaleZaak();

    const verslag = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });

    expect(verslag).toMatchObject({
      vernietigd: [],
      geweigerd: [{ zaak: zaak.melding, reden: 'geen akkoord', zonderTeamleider: false }],
    });
    expect(await bestaat(vd, zaak.melding)).toBe(true);
    expect((await auditVan(zaak.melding)).slice(1)).toEqual([
      'beheer vernietigen geweigerd op melding (bewaartermijn bewaken) door vernietiger_vlietdorp',
    ]);
    expect(
      await vd.selectFrom('vernietigingsverklaring').select('zaak').where('zaak', '=', zaak.melding).execute(),
    ).toEqual([]);
  });

  it('een vastlegging na het akkoord: `niet aan de beurt`, en de zaak blijft (GC-185)', async () => {
    const zaak = await maakKaleZaak();
    await geefAkkoord(zaak.melding);
    await audit(vd, vlietdorp, nuAlsTijdstip(), 'document toevoegen', 'melding', zaak.melding);

    const verslag = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });

    expect(verslag.geweigerd).toEqual([{ zaak: zaak.melding, reden: 'niet aan de beurt', zonderTeamleider: false }]);
    expect(await bestaat(vd, zaak.melding)).toBe(true);
    expect((await auditVan(zaak.melding)).at(-1)).toBe(
      'beheer vernietigen geweigerd op melding (bewaartermijn bewaken) door vernietiger_vlietdorp',
    );
  });

  it('AUD-085: een akkoord terwijl de toekenning nog loopt: `toekenning loopt nog`, en de zaak blijft (GC-227)', async () => {
    const { persoon } = await maakPersoon();
    const zaak = await maakVolleZaak(persoon);
    await geefAkkoord(zaak.melding);
    await sql`update toewijzing_aanbieder set einddatum = '2099-12-31' where id = ${zaak.toewijzing}`.execute(vd);

    const verslag = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });

    expect(verslag.geweigerd).toEqual([{ zaak: zaak.melding, reden: 'toekenning loopt nog', zonderTeamleider: false }]);
    expect(await bestaat(vd, zaak.melding)).toBe(true);

    // Is de toekenning voorbij, dan gaat de zaak met hetzelfde akkoord wel weg. Zo blijft de volle zaak ook niet achter
    // voor de tests van de migraties, die berichtsoorten weghalen.
    await sql`update toewijzing_aanbieder set einddatum = '2012-02-29' where id = ${zaak.toewijzing}`.execute(vd);
    const daarna = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });
    expect(daarna.vernietigd).toEqual([zaak.melding]);
  });

  it('een lopende zaak met een akkoord van eerder: `niet aan de beurt`, en de zaak blijft', async () => {
    const zaak = await maakKaleZaak();
    await geefAkkoord(zaak.melding);
    await vd.updateTable('melding').set({ status: 'in behandeling' }).where('id', '=', zaak.melding).execute();

    const verslag = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });

    expect(verslag.geweigerd).toEqual([{ zaak: zaak.melding, reden: 'niet aan de beurt', zonderTeamleider: false }]);
    expect(await bestaat(vd, zaak.melding)).toBe(true);
  });

  // R-091 en R-092 van wmo-aanvraag, GC-321: zonder bekendgemaakt besluit is er geen categorie, hoe lang geleden de zaak ook eindigde.
  it.each(['doorgestuurd', 'gesloten'] as const)(
    'een zaak die is %s zonder besluit, komt niet op de lijst: geen akkoord mogelijk, en de zaak blijft',
    async (einde) => {
      teller += 1;
      const melding = id(`M-${teller}`);
      const status = einde === 'doorgestuurd' ? 'afgerond' : 'in behandeling';
      await vd
        .insertInto('melding')
        .values({ id: melding, meldingsdatum: '2011-01-11', toegewezen_aan: id('C-15'), status, team: TEAM })
        .execute();
      const van = { melding, actor: id('C-15'), tijdstip: OP };
      if (einde === 'doorgestuurd') {
        await vd
          .insertInto('doorsturing')
          .values({
            ...van,
            soort: 'andere gemeente',
            naar: 'Gemeente Heuvelstad',
            doorgestuurd_op: '2011-02-15',
            reden: 'Synthetische reden',
          })
          .execute();
      } else {
        await vd
          .insertInto('zaaksluiting')
          .values({ ...van, volgnummer: 1, handeling: 'gesloten', reden: 'overleden' })
          .execute();
      }
      await expect(geefAkkoord(melding)).rejects.toThrow('niet op de lijst');

      const verslag = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [melding] });

      // Ook geen weigering: de zaak is niet eens een kandidaat.
      expect(verslag).toMatchObject({ vernietigd: [], geweigerd: [] });
      expect(await bestaat(vd, melding)).toBe(true);
      // De tests van migratie 0135 willen terug kunnen: dat kan alleen zonder doorsturing of sluiting.
      await vd.deleteFrom('doorsturing').where('melding', '=', melding).execute();
      await vd.deleteFrom('zaaksluiting').where('melding', '=', melding).execute();
    },
  );

  it('zonder `voerUit` verandert er niets: alleen een auditregel `raadplegen` van beheer', async () => {
    const { persoon } = await maakPersoon();
    const zaak = await maakVolleZaak(persoon);
    await geefAkkoord(zaak.melding);
    const vooraf = await rijenVan(zaak, persoon);

    const verslag = await vernietigen().ronde(vlietdorp, { voerUit: false, zaken: [zaak.melding] });

    expect(verslag).toMatchObject({ uitgevoerd: false, vernietigd: [zaak.melding], documenten: 1, personen: 0 });
    expect(await rijenVan(zaak, persoon)).toEqual(vooraf);
    expect(
      await vd.selectFrom('vernietigingsverklaring').select('zaak').where('zaak', '=', zaak.melding).execute(),
    ).toEqual([]);
    expect((await auditVan(zaak.melding)).at(-1)).toBe(
      'beheer raadplegen op melding (bewaartermijn bewaken) door vernietiger_vlietdorp',
    );

    // Daarna echt: de volle zaak blijft niet achter voor de tests van de migraties, die berichtsoorten weghalen.
    const echt = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });
    expect(echt.vernietigd).toEqual([zaak.melding]);
  });

  it('de persoon blijft als hij nog een melding heeft, en ook met alleen een contactmoment (GC-187)', async () => {
    const metMelding = await maakPersoon();
    const eerste = await maakVolleZaak(metMelding.persoon);
    const tweede = await maakKaleZaak();
    await sql`insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst)
      values (${tweede.melding}, ${metMelding.persoon}, 'cliënt', 'zonder BSN', ${metMelding.herkomst})`.execute(vd);
    const metContact = await maakPersoon();
    const derde = await maakKaleZaak();
    await sql`insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst)
      values (${derde.melding}, ${metContact.persoon}, 'cliënt', 'zonder BSN', ${metContact.herkomst})`.execute(vd);
    await sql`insert into contactmoment (id, kanaal, onderwerp, tijdstip, persoon, vastgelegd_door)
      values (${id('CM')}, 'telefoon', 'algemene voorziening', ${OP}, ${metContact.persoon}, ${id('C-15')})`.execute(
      vd,
    );
    await geefAkkoord(eerste.melding);
    await geefAkkoord(derde.melding);

    const verslag = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [eerste.melding, derde.melding] });

    expect(verslag).toMatchObject({ vernietigd: [eerste.melding, derde.melding].sort(), personen: 0 });
    const personen = await vd
      .selectFrom('persoon')
      .select('id')
      .where('id', 'in', [metMelding.persoon, metContact.persoon])
      .execute();
    expect(personen.map((p) => p.id).sort()).toEqual([metMelding.persoon, metContact.persoon].sort());
    expect(await bestaat(vd, tweede.melding)).toBe(true);
    // De herkomst van de persoon blijft; die van de koppeling bij de vernietigde zaak is weg.
    const herkomsten = await vd
      .selectFrom('herkomst')
      .select('id')
      .where('id', 'in', [metMelding.herkomst, eerste.koppelherkomst, metContact.herkomst])
      .execute();
    expect(herkomsten.map((h) => h.id).sort()).toEqual([metMelding.herkomst, metContact.herkomst].sort());
  });

  it('een bericht zonder zaak houdt de persoon niet vast: na een herstel gaat hij gewoon mee (R-036, AUD-039)', async () => {
    const { persoon } = await maakPersoon();
    const zaak = await maakVolleZaak(persoon);
    // Wat stap 10 van het herstel schrijft voor wie zijn voorkeur na de back-up wijzigde, met een mislukte kennisgeving.
    const bericht = id(`B-HERSTEL-${zaak.melding}`);
    await sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op)
      values (${bericht}, ${persoon}, null, 'voorkeur opnieuw instellen', '{}', ${OP})`.execute(vd);
    await sql`update kennisgeving_opnieuw_instellen set bericht = ${bericht} where persoon = ${persoon}`.execute(vd);
    await sql`insert into kennisgevingverzending (bericht, tijdstip, uitkomst, reden)
      values (${bericht}, ${OP}, 'niet verstuurd', 'geen adres')`.execute(vd);
    await geefAkkoord(zaak.melding);

    const verslag = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });

    expect(verslag).toMatchObject({ vernietigd: [zaak.melding], personen: 1 });
    expect(Object.entries(await rijenVan(zaak, persoon)).filter(([, n]) => n !== 0)).toEqual([]);
  });

  it('de persoon blijft als alleen een ander domein hem kent, en gaat mee als geen domein hem kent (ADR-0042, V-J22)', async () => {
    // Een nagebootst domein, om beide antwoorden te zien; met de tabellen van Jeugd zelf: `wmo-en-jeugd.integratie.test.ts`
    // (V-J22). De transactie gaat terug.
    const { persoon, herkomst } = await maakPersoon();
    const zaak = await maakKaleZaak();
    await sql`insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst)
      values (${zaak.melding}, ${persoon}, 'cliënt', 'zonder BSN', ${herkomst})`.execute(vd);
    const terug = new Error('terugdraaien');
    const staatEr = async (db: Kysely<Schema>) =>
      (await db.selectFrom('persoon').select('id').where('id', '=', persoon).execute()).length;

    for (const [kent, blijft] of [
      [true, 1],
      [false, 0],
    ] as const) {
      const gevraagd: string[] = [];
      await expect(
        vd.transaction().execute(async (trx) => {
          const uitkomst = await verwijderZaakMetPersonen(trx, zaak.melding, async (_trx, wie) => {
            gevraagd.push(wie);
            return kent;
          });
          expect(uitkomst).toEqual({ personen: 1 - blijft });
          expect(await staatEr(trx)).toBe(blijft);
          throw terug;
        }),
      ).rejects.toBe(terug);
      expect(gevraagd).toEqual([persoon]);
    }
    expect(await staatEr(vd)).toBe(1);
  });

  it('een zaak met hetzelfde nummer in een andere gemeente blijft ongemoeid (GC-190)', async () => {
    const zaak = await maakKaleZaak();
    await maakKaleZaak(hs, heuvelstad, zaak.melding);
    await geefAkkoord(zaak.melding);

    const verslag = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });

    expect(verslag.vernietigd).toEqual([zaak.melding]);
    expect(await bestaat(vd, zaak.melding)).toBe(false);
    expect(await bestaat(hs, zaak.melding)).toBe(true);
    expect(
      await hs.selectFrom('vernietigingsverklaring').select('zaak').where('zaak', '=', zaak.melding).execute(),
    ).toEqual([]);
    // En een ronde voor Heuvelstad zonder oordeel daar weigert, ook al gaf Vlietdorp akkoord.
    const inHeuvelstad = await vernietigen().ronde(heuvelstad, { voerUit: true, zaken: [zaak.melding] });
    expect(inHeuvelstad).toMatchObject({ vernietigd: [], geweigerd: [{ zaak: zaak.melding, reden: 'geen akkoord' }] });
    expect(await bestaat(hs, zaak.melding)).toBe(true);
  });

  it('twee runs tegelijk maken één verklaring en één auditregel `vernietigen`, en geen van beide faalt (GC-191)', async () => {
    const zaak = await maakKaleZaak();
    await geefAkkoord(zaak.melding);

    // Een derde transactie houdt de melding vast tot beide runs erop wachten (LES-0015). De runs starten pas als die
    // transactie de lock heeft: anders kan een run hem eerder pakken en wacht er niemand.
    let laatLos: () => void = () => undefined;
    const vrij = new Promise<void>((klaar) => {
      laatLos = klaar;
    });
    let heeftLock: () => void = () => undefined;
    const vergrendeldDoorDerde = new Promise<void>((klaar) => {
      heeftLock = klaar;
    });
    const vastgehouden = vd.transaction().execute(async (trx) => {
      await trx.selectFrom('melding').select('id').where('id', '=', zaak.melding).forUpdate().execute();
      heeftLock();
      await vrij;
    });
    await vergrendeldDoorDerde;
    const runs = [1, 2].map(() => vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] }));
    try {
      await expect
        .poll(
          async () => {
            const { rows } = await sql<{ aantal: string }>`
              select count(*) as aantal from pg_stat_activity a
              where a.usename = 'vernietiger_vlietdorp' and cardinality(pg_blocking_pids(a.pid)) > 0`.execute(vd);
            return Number(rows[0]?.aantal);
          },
          { timeout: 4000, interval: 50 },
        )
        .toBe(2);
    } finally {
      laatLos();
      await vastgehouden;
    }
    const verslagen = await Promise.all(runs);

    expect(verslagen.map((v) => v.vernietigd.length).sort()).toEqual([0, 1]);
    expect(verslagen.flatMap((v) => [...v.geweigerd, ...v.bezet])).toEqual([]);
    expect(
      await vd.selectFrom('vernietigingsverklaring').select('zaak').where('zaak', '=', zaak.melding).execute(),
    ).toEqual([{ zaak: zaak.melding }]);
    expect((await auditVan(zaak.melding)).filter((r) => r.startsWith('beheer '))).toEqual([
      'beheer vernietigen op melding (bewaartermijn bewaken) door vernietiger_vlietdorp',
    ]);
  });

  it('een zaak die te lang vastgehouden wordt: niets weg, en een auditregel `vernietigen bezet`', async () => {
    const zaak = await maakKaleZaak();
    await geefAkkoord(zaak.melding);

    let laatLos: () => void = () => undefined;
    const vrij = new Promise<void>((klaar) => {
      laatLos = klaar;
    });
    // De ronde begint pas als de andere transactie de lock echt heeft (LES-0015): anders wint de ronde soms.
    let heeftLock: () => void = () => undefined;
    const vergrendeld = new Promise<void>((klaar) => {
      heeftLock = klaar;
    });
    const vastgehouden = vd.transaction().execute(async (trx) => {
      await trx.selectFrom('melding').select('id').where('id', '=', zaak.melding).forUpdate().execute();
      heeftLock();
      await vrij;
    });
    await vergrendeld;
    let verslag;
    try {
      verslag = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });
    } finally {
      laatLos();
      await vastgehouden;
    }

    expect(verslag).toMatchObject({ vernietigd: [], bezet: [zaak.melding] });
    expect(await bestaat(vd, zaak.melding)).toBe(true);
    expect((await auditVan(zaak.melding)).at(-1)).toBe(
      'beheer vernietigen bezet op melding (bewaartermijn bewaken) door vernietiger_vlietdorp',
    );
  }, 20_000);

  it('de hele gemeente, zonder `zaken`, als proef: de eigen zaak met akkoord staat erbij en er verandert niets', async () => {
    const zaak = await maakKaleZaak();
    await geefAkkoord(zaak.melding);

    const verslag = await vernietigen().ronde(vlietdorp, { voerUit: false });

    expect(verslag.uitgevoerd).toBe(false);
    expect(verslag.vernietigd).toContain(zaak.melding);
    expect(await bestaat(vd, zaak.melding)).toBe(true);
  });
});

describe('de objecten van een vernietigde zaak (R-036; ADR-0041, optie 4A)', () => {
  // De objectopslag zelf is nagebootst: wat de echte doet, toetst `objectvernietiger.integratie.test.ts`. Hier gaat
  // het om de lijst en de verklaring in de database, als de rol vernietiger_<gemeente>.
  class Nagebootst implements Objectverwijderaar {
    readonly gevraagd: string[] = [];
    weigert = false;
    async verwijderAlleVersies(_gemeente: GemeenteId, sleutel: string): Promise<number> {
      this.gevraagd.push(sleutel);
      if (this.weigert) throw new Error('de opslag weigert');
      return 2;
    }
  }
  const opruimen = () => new ObjectenOpruimen(new ObjectWachtrij(vernietigerDatabases, 'wmo'), () => nuAlsTijdstip());
  const verklaring = (zaak: string) =>
    vd
      .selectFrom('vernietigingsverklaring')
      .select(['objecten_verwijderd_op', 'vernietigd_op'])
      .where('zaak', '=', zaak)
      .executeTakeFirstOrThrow();
  const wachtend = async (zaak: string) =>
    (await vd.selectFrom('te_vernietigen_object').select('objectsleutel').where('zaak', '=', zaak).execute()).map(
      (r) => r.objectsleutel,
    );

  async function vernietigdeZaak(): Promise<Zaak> {
    const { persoon } = await maakPersoon();
    const zaak = await maakVolleZaak(persoon);
    await geefAkkoord(zaak.melding);
    await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });
    expect(await wachtend(zaak.melding)).toEqual([zaak.objectsleutel]);
    return zaak;
  }

  it('het object weg, de lijst leeg, de verklaring compleet en één auditregel van beheer', async () => {
    const zaak = await vernietigdeZaak();
    const opslag = new Nagebootst();

    const verslag = await opruimen().ronde(vlietdorp, opslag, { zaken: [zaak.melding] });

    expect(verslag).toEqual({ uitgevoerd: true, zaken: [zaak.melding], objecten: 1, versies: 2, mislukt: [] });
    expect(opslag.gevraagd).toEqual([zaak.objectsleutel]);
    expect(await wachtend(zaak.melding)).toEqual([]);
    const v = await verklaring(zaak.melding);
    expect(v.objecten_verwijderd_op).not.toBeNull();
    expect(new Date(String(v.objecten_verwijderd_op)).getTime()).toBeGreaterThanOrEqual(
      new Date(String(v.vernietigd_op)).getTime(),
    );
    expect((await auditVan(zaak.melding)).slice(-2)).toEqual([
      'beheer vernietigen op melding (bewaartermijn bewaken) door vernietiger_vlietdorp',
      'beheer objecten vernietigen op melding (bewaartermijn bewaken) door vernietiger_vlietdorp',
    ]);

    // Nog een keer: de zaak wacht niet meer, er komt geen tweede auditregel en de opslag wordt niets gevraagd.
    const opnieuw = await opruimen().ronde(vlietdorp, opslag, { zaken: [zaak.melding] });
    expect(opnieuw).toMatchObject({ zaken: [], objecten: 0, mislukt: [] });
    expect(opslag.gevraagd).toEqual([zaak.objectsleutel]);
    expect((await auditVan(zaak.melding)).filter((r) => r.includes('objecten vernietigen'))).toHaveLength(1);
  });

  it('weigert de opslag, dan blijft het object op de lijst en de verklaring onvolledig; een volgende run maakt het af', async () => {
    const zaak = await vernietigdeZaak();
    const opslag = new Nagebootst();
    opslag.weigert = true;

    const eerste = await opruimen().ronde(vlietdorp, opslag, { zaken: [zaak.melding] });

    expect(eerste).toMatchObject({ zaken: [], objecten: 0, mislukt: [zaak.melding] });
    expect(await wachtend(zaak.melding)).toEqual([zaak.objectsleutel]);
    expect((await verklaring(zaak.melding)).objecten_verwijderd_op).toBeNull();
    expect((await auditVan(zaak.melding)).some((r) => r.includes('objecten vernietigen'))).toBe(false);

    opslag.weigert = false;
    const tweede = await opruimen().ronde(vlietdorp, opslag, { zaken: [zaak.melding] });
    expect(tweede).toMatchObject({ zaken: [zaak.melding], objecten: 1, mislukt: [] });
    expect((await verklaring(zaak.melding)).objecten_verwijderd_op).not.toBeNull();
  });

  it('een object waar nog een document naar wijst, blijft staan en de opslag wordt er niet om gevraagd', async () => {
    const zaak = await vernietigdeZaak();
    const levend = await maakKaleZaak();
    await sql`insert into document (id, melding, soort, herkomst, onderwerp, mediatype, grootte, sha256, objectsleutel,
        objectversie, toegevoegd_door, toegevoegd_op)
      values (${levend.document}, ${levend.melding}, 'offerte', 'consulent', 'Synthetische offerte', 'application/pdf',
        10, ${'a'.repeat(64)}, ${zaak.objectsleutel}, 'v1', ${id('C-15')}, ${OP})`.execute(vd);
    const opslag = new Nagebootst();

    const verslag = await opruimen().ronde(vlietdorp, opslag, { zaken: [zaak.melding] });

    expect(verslag).toMatchObject({ zaken: [], objecten: 0, mislukt: [zaak.melding] });
    expect(opslag.gevraagd).toEqual([]);
    expect(await wachtend(zaak.melding)).toEqual([zaak.objectsleutel]);
  });

  it('als proef: telt wat wacht en verandert niets', async () => {
    const zaak = await vernietigdeZaak();

    const verslag = await opruimen().ronde(vlietdorp, undefined, { zaken: [zaak.melding] });

    expect(verslag).toEqual({ uitgevoerd: false, zaken: [zaak.melding], objecten: 1, versies: 0, mislukt: [] });
    expect(await wachtend(zaak.melding)).toEqual([zaak.objectsleutel]);
    expect((await verklaring(zaak.melding)).objecten_verwijderd_op).toBeNull();
  });

  it('een zaak zonder documenten: de verklaring is na de ronde compleet', async () => {
    const zaak = await maakKaleZaak();
    await geefAkkoord(zaak.melding);
    await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });

    const verslag = await opruimen().ronde(vlietdorp, new Nagebootst(), { zaken: [zaak.melding] });

    expect(verslag).toMatchObject({ zaken: [zaak.melding], objecten: 0, mislukt: [] });
    expect((await verklaring(zaak.melding)).objecten_verwijderd_op).not.toBeNull();
  });
  it('tot in de echte objectopslag: de inhoud van het document is na de run niet meer op te halen', async () => {
    const objectopslag = new Objectopslag(leesObjectopslagConfiguratie(process.env, namen));
    const objectvernietiger = new Objectvernietiger(leesObjectopslagBeheer(process.env), vlietdorp);
    try {
      const inhoud = new TextEncoder().encode(`%PDF-1.7 synthetisch document van een oude zaak ${run}`);
      const bewaard = await objectopslag.bewaar(vlietdorp, inhoud, 'application/pdf');
      const zaak = await maakKaleZaak();
      await sql`insert into document (id, melding, soort, herkomst, onderwerp, mediatype, grootte, sha256,
          objectsleutel, objectversie, toegevoegd_door, toegevoegd_op)
        values (${zaak.document}, ${zaak.melding}, 'offerte', 'consulent', 'Synthetische offerte', 'application/pdf',
          ${bewaard.grootte}, ${bewaard.sha256}, ${bewaard.sleutel}, ${bewaard.versie}, ${id('C-15')}, ${OP})`.execute(
        vd,
      );
      await audit(vd, vlietdorp, OP, 'document toevoegen', 'document', zaak.document);
      await geefAkkoord(zaak.melding);
      expect(await objectopslag.haal(vlietdorp, bewaard)).toEqual(inhoud);

      const inDeDatabase = await vernietigen().ronde(vlietdorp, { voerUit: true, zaken: [zaak.melding] });
      // Tussen de twee stappen: de zaak is weg, het object staat er nog en wacht op de lijst.
      expect(inDeDatabase).toMatchObject({ vernietigd: [zaak.melding], documenten: 1 });
      expect(await wachtend(zaak.melding)).toEqual([bewaard.sleutel]);
      expect(await objectopslag.haal(vlietdorp, bewaard)).toEqual(inhoud);

      const verslag = await opruimen().ronde(vlietdorp, objectvernietiger, { zaken: [zaak.melding] });

      expect(verslag).toEqual({ uitgevoerd: true, zaken: [zaak.melding], objecten: 1, versies: 1, mislukt: [] });
      await expect(objectopslag.haal(vlietdorp, bewaard)).rejects.toThrow();
      expect(await wachtend(zaak.melding)).toEqual([]);
      expect((await verklaring(zaak.melding)).objecten_verwijderd_op).not.toBeNull();
    } finally {
      objectopslag.sluit();
      objectvernietiger.sluit();
    }
  });
});
