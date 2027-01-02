import { type Kysely, sql } from 'kysely';

// Een aanvraag bijzondere bijstand op papier aannemen (R-097 in docs/context/inkomen/regels.md; akkoord van Matthijs op 2027-01-02).
//
// - `inkomensaanvraag.weg`: ook per post en aan de balie. Dan is `ontvangen_op` het tijdstip van invoeren en `datum_van_ontvangst` de dag waarop de brief
//   binnenkwam: dezelfde dag of eerder. `ingevoerd_door` is de medewerker die haar aannam.
// - `kantoor` en `kantoor_wil_betaling`: van welk kantoor de brief kwam, en of dat het geld zelf wil krijgen. Dan gaat de aanvraag buiten de route (V-I12).
// - `inkomensfeit` en `inkomensrekening`: de herkomst `op papier`. De inwoner gaf het op, een medewerker nam het over.
// - Op papier kan iets ontbreken. De consulent vraagt dan om een opgave (`inkomensaanvulling`, `inkomensontvangst`, `inkomensdocument`), en blijft die uit, dan kan de
//   gemeente besluiten niet te behandelen. Zo'n besluit en het sluiten van dat dossier kunnen er zijn zonder een enkel feit: `feit` is dan leeg.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const OUD = `'besluit van de Raad', 'bewijs van inkomen', 'nota van de advocaat'`;
const OPGAVEN = `'opgave woonsituatie', 'opgave vermogen', 'opgave rekeningnummer'`;
const REDENEN = `'niet alleenstaand', 'jonger dan 21', 'pensioenleeftijd', 'leeftijd niet te bepalen'`;

const eis = (tabel: string, naam: string, wat: string) => [
  `alter table ${tabel} drop constraint if exists ${tabel}_${naam}`,
  `alter table ${tabel} add constraint ${tabel}_${naam} check (${wat})`,
];

/** Waar om gevraagd kan worden, en wat er binnen kan komen. */
const stukken = (erbij: string, scan: string) => [
  ...eis('inkomensdocument', 'soort_geldig', `soort in (${OUD}, 'bewijs van teruggave'${erbij}${scan})`),
  ...eis('inkomensaanvulling', 'stukken_geldig', `cardinality(stukken) >= 1 and stukken <@ array[${OUD}${erbij}]`),
  ...eis('inkomensontvangst', 'soort_geldig', `soort in (${OUD}${erbij})`),
  ...eis(
    'inkomensbesluitconcept',
    'soort_geldig',
    `case soort
      when 'toekenning' then bedrag > 0 and bedrag is not null and grond is null and berekening is not null
      when 'afwijzing' then bedrag is null and afwijking_reden is null and grond is not null
        and grond in ('kosten', 'noodzaak', 'omstandigheden', 'te laat', 'draagkracht', 'drempelbedrag')
        and (berekening is not null) = (grond in ('draagkracht', 'drempelbedrag'))
      when 'niet behandelen' then bedrag is null and afwijking_reden is null and grond is null and weigert_om_drempel is null
        and stukken is not null and cardinality(stukken) >= 1
        and stukken <@ array['bewijs van inkomen', 'nota van de advocaat'${erbij}]
      when 'terugvordering' then coalesce(bedrag > 0 and bedrag <= hoogstens, false)
      when 'afzien van terugvordering' then bedrag is null
      else false end`,
  ),
];

const herkomsten = (lijst: string) =>
  ['inkomensfeit', 'inkomensrekening'].flatMap((tabel) => eis(tabel, 'herkomst_geldig', `herkomst in (${lijst})`));

// Wie voorbereidde, stelt niet vast en geeft niet vrij (0097, 0100 en 0104). Daar hoort ook bij wie de aanvraag aannam, ook als er niets in de brief stond om over te nemen.
// De functies blijven verder zoals ze zijn, met dezelfde rechten.
const BEWAKERS = [
  ['inkomensbesluit_bewaak()', 'new.aanvraag'],
  ['betaalvrijgave_bewaak()', 'opdracht.aanvraag'],
  ['betaalbeslissing_bewaak()', 'opdracht.aanvraag'],
] as const;

const bewaker = (functie: string, aanvraag: string, erbij: boolean) => {
  const na = `select actor from inkomensbeoordeling where aanvraag = ${aanvraag}`;
  const wieAannam = ` union all select ingevoerd_door from inkomensaanvraag where id = ${aanvraag} and ingevoerd_door is not null`;
  return `do $buiten$
  declare
    oud text := pg_get_functiondef('public.${functie}'::regprocedure);
    zonder text := replace(oud, '${wieAannam}', '');
  begin
    if position('${na}' in zonder) = 0 then
      raise exception '${functie} is anders dan verwacht';
    end if;
    execute ${erbij ? `replace(zonder, '${na}', '${na}${wieAannam}')` : 'zonder'};
  end
  $buiten$`;
};

/** De view van 0116. Een dossier dat sloot zonder feit, is weer open zodra er een feit bij komt. */
const inGeslotenDossier = (van: string, naar: string) => `do $buiten$
  declare
    oud text := pg_get_viewdef('public.gesloten_inkomensdossier'::regclass);
    nieuw text := replace(oud, '${van}', '${naar}');
  begin
    if nieuw <> oud then
      execute format('create or replace view gesloten_inkomensdossier with (security_barrier = true) as %s', nieuw);
    elsif position('${naar}' in oud) = 0 then
      raise exception 'gesloten_inkomensdossier is anders dan verwacht';
    end if;
  end
  $buiten$`;
const MET_FEIT = 'f.volgnummer > s.feit';
const OOK_ZONDER_FEIT = 'f.volgnummer > COALESCE(s.feit, 0)';

const STAPPEN_UP = [
  `alter table inkomensaanvraag
     add column if not exists ingevoerd_door text,
     add column if not exists kantoor text,
     add column if not exists kantoor_wil_betaling boolean`,
  ...eis('inkomensaanvraag', 'weg_geldig', `weg in ('portaal', 'post', 'balie')`),
  ...eis(
    'inkomensaanvraag',
    'datum_klopt',
    `case weg when 'portaal' then datum_van_ontvangst = (ontvangen_op at time zone 'Europe/Amsterdam')::date
      else datum_van_ontvangst <= (ontvangen_op at time zone 'Europe/Amsterdam')::date end`,
  ),
  ...eis(
    'inkomensaanvraag',
    'papier_geldig',
    `case weg when 'portaal' then num_nonnulls(ingevoerd_door, kantoor, kantoor_wil_betaling) = 0
      else coalesce(btrim(ingevoerd_door) <> '', false) and instemming_portaal_op is null
        and (kantoor is null) = (kantoor_wil_betaling is null)
        and coalesce(btrim(kantoor) <> '' and length(kantoor) <= 200, true) end`,
  ),
  ...eis(
    'inkomensaanvraag',
    'buiten_de_route_geldig',
    `buiten_de_route <@ array[${REDENEN}, 'kantoor vraagt betaling']
      and ('kantoor vraagt betaling' = any (buiten_de_route)) = coalesce(kantoor_wil_betaling, false)`,
  ),
  ...herkomsten(`'inwoner', 'op papier', 'medewerker'`),
  ...BEWAKERS.map(([functie, aanvraag]) => bewaker(functie, aanvraag, true)),
  ...stukken(`, ${OPGAVEN}`, `, 'aanvraag op papier'`),
  `alter table inkomensbesluitconcept alter column feit drop not null`,
  ...eis('inkomensbesluitconcept', 'zonder_feit', `feit is not null or soort = 'niet behandelen'`),
  `alter table inkomenssluiting alter column feit drop not null`,
  inGeslotenDossier(MET_FEIT, OOK_ZONDER_FEIT),
];

// Een aanvraag op papier is een zaak, en een gevraagde opgave hoort bij een zaak: terug kan alleen zolang ze er niet zijn.
const STAPPEN_DOWN = [
  `do $$
   begin
     if exists (select 1 from inkomensaanvraag where weg <> 'portaal')
       or exists (select 1 from inkomensaanvulling where stukken && array[${OPGAVEN}]) then
       raise exception 'er zijn aanvragen bijzondere bijstand op papier; die gaan niet weg (R-097)';
     end if;
   end
   $$`,
  inGeslotenDossier(OOK_ZONDER_FEIT, MET_FEIT),
  `alter table inkomenssluiting alter column feit set not null`,
  `alter table inkomensbesluitconcept drop constraint if exists inkomensbesluitconcept_zonder_feit`,
  `alter table inkomensbesluitconcept alter column feit set not null`,
  ...stukken('', ''),
  ...BEWAKERS.map(([functie, aanvraag]) => bewaker(functie, aanvraag, false)),
  ...herkomsten(`'inwoner', 'medewerker'`),
  ...eis('inkomensaanvraag', 'buiten_de_route_geldig', `buiten_de_route <@ array[${REDENEN}]`),
  ...eis('inkomensaanvraag', 'weg_geldig', `weg in ('portaal')`),
  ...eis(
    'inkomensaanvraag',
    'datum_klopt',
    `datum_van_ontvangst = (ontvangen_op at time zone 'Europe/Amsterdam')::date`,
  ),
  `alter table inkomensaanvraag drop constraint if exists inkomensaanvraag_papier_geldig`,
  `alter table inkomensaanvraag
     drop column if exists ingevoerd_door,
     drop column if exists kantoor,
     drop column if exists kantoor_wil_betaling`,
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
