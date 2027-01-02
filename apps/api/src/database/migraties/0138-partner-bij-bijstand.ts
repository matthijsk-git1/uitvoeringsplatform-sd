import { type Kysely, sql } from 'kysely';

// Een partner bij een aanvraag bijzondere bijstand (R-098 en R-099 in docs/context/inkomen/regels.md; ADR-0056; akkoord van Matthijs op 2027-01-02).
//
// - `inkomenspartner`: hoogstens één partner per aanvraag, en nooit de aanvrager zelf. Alleen het interne ID en waarop de koppeling rust, zoals bij de aanvrager.
// - `inkomensfeit`: de toestemming van de partner. Die komt van de partner in het portaal (herkomst `partner`), van papier of van een medewerker, nooit van de aanvrager.
// - `draagkrachtperiode.partner`: de periode is van twee mensen samen. Perioden van dezelfde inwoner overlappen nooit, in welke rol die er ook in staat.
// - Een vaststelling, verbruik of berekening hoort bij een periode van precies de mensen van de aanvraag. Dat kan geen vreemde sleutel meer bewaken, want de
//   partner van toen kan de aanvrager van nu zijn: een trigger doet het.
// - `draagkracht_zonder_dossier` kijkt naar de perioden van beiden.
// - `parameter`: twee landelijke bedragen voor een stel.
// - `lopende_termijnen` (0134): het antwoord van de partner is ook een gevraagd stuk dat binnen is, zoals het domein het telt (R-063, R-077 van wmo-melding).
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const REDENEN = `'niet alleenstaand', 'jonger dan 21', 'pensioenleeftijd', 'leeftijd niet te bepalen', 'kantoor vraagt betaling'`;
const REDENEN_PARTNER = `'partner jonger dan 21', 'partner pensioenleeftijd', 'leeftijd partner niet te bepalen', 'zaak tussen partners', 'eerst een gesprek',
        'andere draagkrachtperiode'`;
const STUKKEN = `'besluit van de Raad', 'bewijs van inkomen', 'nota van de advocaat', 'opgave woonsituatie', 'opgave vermogen', 'opgave rekeningnummer'`;
const TOESTEMMING = `'toestemming partner'`;
const PARAMETERS = `('norm alleenstaande', 'landelijk', 'centen'),
    ('vermogensgrens alleenstaande', 'landelijk', 'centen'),
    ('drempelbedrag', 'landelijk', 'centen'),
    ('vrijgesteld percentage', 'gemeente', 'honderdste procent'),
    ('draagkrachtpercentage', 'gemeente', 'honderdste procent'),
    ('draagkrachtperiode', 'gemeente', 'maanden'),
    ('drempelbedrag toepassen', 'gemeente', 'ja of nee'),
    ('eigen drempelbedrag', 'gemeente', 'centen'),
    ('aanvraagtermijn', 'gemeente', 'maanden')`;
const PARAMETERS_STEL = `,
    ('norm gehuwden', 'landelijk', 'centen'),
    ('vermogensgrens gehuwden', 'landelijk', 'centen')`;

const eis = (tabel: string, naam: string, wat: string) => [
  `alter table ${tabel} drop constraint if exists ${tabel}_${naam}`,
  `alter table ${tabel} add constraint ${tabel}_${naam} check (${wat})`,
];

const buitenDeRoute = (erbij: string) =>
  eis(
    'inkomensaanvraag',
    'buiten_de_route_geldig',
    `buiten_de_route <@ array[${REDENEN}${erbij}]
      and ('kantoor vraagt betaling' = any (buiten_de_route)) = coalesce(kantoor_wil_betaling, false)`,
  );

/** De lijsten van 0137, met wat er over de partner bij komt. */
const stukken = (erbij: string) => [
  ...eis(
    'inkomensdocument',
    'soort_geldig',
    `soort in (${STUKKEN}, 'bewijs van teruggave', 'aanvraag op papier'${erbij})`,
  ),
  ...eis('inkomensaanvulling', 'stukken_geldig', `cardinality(stukken) >= 1 and stukken <@ array[${STUKKEN}${erbij}]`),
  ...eis('inkomensontvangst', 'soort_geldig', `soort in (${STUKKEN}${erbij})`),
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
        and stukken <@ array['bewijs van inkomen', 'nota van de advocaat', 'opgave woonsituatie', 'opgave vermogen', 'opgave rekeningnummer'${erbij}]
      when 'terugvordering' then coalesce(bedrag > 0 and bedrag <= hoogstens, false)
      when 'afzien van terugvordering' then bedrag is null
      else false end`,
  ),
];

/** De eis van 0107. `geen`: bij elke andere soort is de toestemming leeg. */
const feitwaarde = (geen: string, erbij: string) => {
  const leeg = ` and betaald_door is null and stuk is null and intrekkingsreden is null${geen}`;
  return eis(
    'inkomensfeit',
    'waarde_geldig',
    `coalesce(case soort
      when 'eigen bijdrage' then bedrag >= 0 and getoonde_grens is null and leefvorm is null${leeg}
      when 'inkomen' then bedrag >= 0 and getoonde_grens is null and leefvorm is null${leeg}
      when 'vermogen' then getoonde_grens >= 0 and coalesce(bedrag > getoonde_grens, true) and leefvorm is null${leeg}
      when 'leefvorm' then leefvorm in ('alleen', 'met partner', 'met kind', 'met anderen')
        and bedrag is null and getoonde_grens is null${leeg}
      when 'teruggave' then (bedrag > 0 or (bedrag = 0 and vervangt is not null)) and betaald_door in ('Raad', 'advocaat')
        and btrim(stuk) <> '' and length(stuk) <= 500 and herkomst = 'medewerker'
        and getoonde_grens is null and leefvorm is null and intrekkingsreden is null${geen}
      when 'toevoeging ingetrokken' then intrekkingsreden in ('geldelijk resultaat van de zaak', 'onjuiste gegevens',
          'eigen bijdrage niet betaald', 'ander inkomen in het peiljaar') and herkomst = 'medewerker'
        and bedrag is null and getoonde_grens is null and leefvorm is null and betaald_door is null and stuk is null${geen}
      ${erbij}
      end, false)`,
  );
};

/** De bewaking van 0114. `slot`: op wie een schrijver wacht. `zelfde`: wanneer een andere periode van dezelfde inwoner is. */
const bewaak = (slot: string, zelfde: string) => `create or replace function draagkracht_bewaak() returns trigger
   language plpgsql set search_path = public, pg_temp as $$
   declare
     over bigint;
     samen text;
     wie text;
   begin
     ${slot}
     if tg_table_name = 'draagkrachtperiode' then
       if exists (select 1 from draagkrachtperiode p
           where ${zelfde} and p.vanaf <= new.tot_en_met and new.vanaf <= p.tot_en_met) then
         raise exception 'deze periode overlapt een andere van dezelfde inwoner (R-065)' using errcode = 'exclusion_violation';
       end if;
     elsif tg_table_name = 'draagkrachtvaststelling' then
       if new.volgnummer > 1 and not exists (select 1 from draagkrachtvaststelling v
           where v.persoon = new.persoon and v.vanaf = new.vanaf and v.volgnummer = new.volgnummer - 1 and v.bedrag > new.bedrag) then
         raise exception 'binnen een periode gaat de draagkracht alleen omlaag (R-065)' using errcode = 'check_violation';
       end if;
     elsif new.nummer = 0 then
       select v.bedrag - (select coalesce(sum(g.bedrag), 0) from draagkrachtverbruik g where g.persoon = new.persoon and g.vanaf = new.vanaf)
           - (select p.verbruikt_door_vernietigde from draagkrachtperiode p where p.persoon = new.persoon and p.vanaf = new.vanaf)
         into over from draagkrachtvaststelling v
         where v.persoon = new.persoon and v.vanaf = new.vanaf order by v.volgnummer desc limit 1;
       if over is null or new.bedrag > greatest(over, 0) then
         raise exception 'er is minder draagkracht over dan dit besluit verbruikt (R-065)' using errcode = 'check_violation';
       end if;
     end if;
     return new;
   end
   $$`;
// Bij een stel wacht elke schrijver op beiden, altijd in dezelfde volgorde, met de sleutel van `vergrendelInwoner`.
const VAN_BEIDEN = bewaak(
  `if tg_table_name = 'draagkrachtperiode' then
       samen := new.partner;
     else
       select p.partner into samen from draagkrachtperiode p where p.persoon = new.persoon and p.vanaf = new.vanaf;
     end if;
     for wie in select w from unnest(array[new.persoon, samen]) w where w is not null order by w collate "C" loop
       perform pg_advisory_xact_lock(hashtextextended('inkomensinwoner:' || wie, 0));
     end loop;`,
  `array[p.persoon, p.partner] && array[new.persoon, new.partner]`,
);
const VAN_EEN = bewaak(
  `perform pg_advisory_xact_lock(hashtextextended('inkomensinwoner:' || new.persoon, 0));`,
  `p.persoon = new.persoon`,
);

/** De functie van 0114, over de perioden van iedereen bij de aanvraag. `mensen` geeft die mensen. */
const zonderDossier = (
  mensen: string,
) => `create or replace function draagkracht_zonder_dossier(_aanvraag text) returns void
   language plpgsql security definer set search_path = public, pg_temp as $$
   declare
     mensen text[];
     wie text;
   begin
     if not exists (select 1 from vernietigingsverklaring v where v.zaak = _aanvraag and v.domein = 'inkomen') then
       raise exception 'zonder verklaring van vernietiging blijft de draagkracht staan (R-073)' using errcode = 'check_violation';
     end if;
     select array_agg(w.persoon) into mensen from (${mensen}) w;
     if mensen is null then
       return;
     end if;
     for wie in select w from unnest(mensen) w order by w collate "C" loop
       perform pg_advisory_xact_lock(hashtextextended('inkomensinwoner:' || wie, 0));
     end loop;
     update draagkrachtperiode p set verbruikt_door_vernietigde = p.verbruikt_door_vernietigde + v.bedrag
       from (select g.persoon, g.vanaf, sum(g.bedrag) as bedrag from draagkrachtverbruik g where g.aanvraag = _aanvraag group by g.persoon, g.vanaf) v
       where p.persoon = v.persoon and p.vanaf = v.vanaf;
     delete from draagkrachtverbruik where aanvraag = _aanvraag;
     delete from inkomensberekening_draagkracht where aanvraag = _aanvraag;
     update draagkrachtvaststelling set aanvraag = null, berekening = null, actor = null, tijdstip = null, reden = null
       where aanvraag = _aanvraag;
     delete from draagkrachtvaststelling w
       where w.persoon = any (mensen)
         and not exists (select 1 from draagkrachtvaststelling v where v.persoon = w.persoon and v.vanaf = w.vanaf and v.aanvraag is not null)
         and not exists (select 1 from draagkrachtverbruik g where g.persoon = w.persoon and g.vanaf = w.vanaf)
         and not exists (select 1 from inkomensberekening_draagkracht b where b.persoon = w.persoon and b.vanaf = w.vanaf);
     delete from draagkrachtperiode p
       where p.persoon = any (mensen)
         and not exists (select 1 from draagkrachtvaststelling v where v.persoon = p.persoon and v.vanaf = p.vanaf);
   end
   $$`;

// Het antwoord van de partner is een stuk dat binnen is. De rest van de functie blijft zoals 0134 tot en met 0136 haar maakten, met dezelfde rechten.
const RAADSBESLUIT = `select f.aanvraag, 'besluit van de Raad', f.bekend_op, f.vastgelegd_op from public.inkomensfeit f where f.soort = 'eigen bijdrage'`;
const MET_ANTWOORD = `${RAADSBESLUIT}
    union all
    select f.aanvraag, f.soort, f.bekend_op, f.vastgelegd_op from public.inkomensfeit f where f.soort = ${TOESTEMMING}`;
const inLopendeTermijnen = (van: string, naar: string, kentAntwoord: boolean) => `do $buiten$
  declare
    oud text := pg_get_functiondef('public.lopende_termijnen(text)'::regprocedure);
    nieuw text := replace(oud, $van$${van}$van$, $naar$${naar}$naar$);
  begin
    if (position('''toestemming partner''' in oud) > 0) = ${kentAntwoord} then
      if nieuw = oud then raise exception 'lopende_termijnen is anders dan verwacht'; end if;
      execute nieuw;
    end if;
  end
  $buiten$`;

const VAN_DE_AANVRAAG = ['draagkrachtvaststelling', 'draagkrachtverbruik', 'inkomensberekening_draagkracht'] as const;

const STAPPEN_UP = [
  `create table if not exists inkomenspartner (
    aanvraag text primary key references inkomensaanvraag (id),
    persoon text not null references persoon (id),
    koppelgrond text not null,
    koppelherkomst text not null references herkomst (id),
    constraint inkomenspartner_koppelgrond_geldig check (koppelgrond in ('gelijk BSN', 'geen bestaande persoon met dit BSN'))
  )`,
  `create index if not exists inkomenspartner_persoon on inkomenspartner (persoon)`,
  `create or replace function inkomenspartner_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   begin
     if exists (select 1 from inkomensaanvraag a where a.id = new.aanvraag and a.persoon = new.persoon) then
       raise exception 'de partner is de aanvrager zelf (R-098)' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  `create or replace trigger inkomenspartner_bewaak before insert on inkomenspartner
     for each row execute function inkomenspartner_bewaak()`,
  ...buitenDeRoute(`, ${REDENEN_PARTNER}`),

  `alter table inkomensfeit add column if not exists toestemming text`,
  ...feitwaarde(
    ` and toestemming is null`,
    `when 'toestemming partner' then toestemming in ('ja', 'nee') and herkomst <> 'inwoner'
        and bedrag is null and getoonde_grens is null and leefvorm is null and betaald_door is null and stuk is null and intrekkingsreden is null`,
  ),
  ...eis(
    'inkomensfeit',
    'herkomst_geldig',
    `herkomst in ('inwoner', 'op papier', 'medewerker') or (herkomst = 'partner' and soort = 'toestemming partner')`,
  ),
  ...stukken(`, ${TOESTEMMING}`),
  `alter table parameter drop constraint if exists parameter_soort_geldig`,
  `alter table parameter add constraint parameter_soort_geldig check ((naam, niveau, eenheid) in (${PARAMETERS}${PARAMETERS_STEL}))`,

  `alter table draagkrachtperiode add column if not exists partner text references persoon (id)`,
  ...eis('draagkrachtperiode', 'partner_is_een_ander', `partner <> persoon`),
  `create index if not exists draagkrachtperiode_partner on draagkrachtperiode (partner)`,
  VAN_BEIDEN,
  `create or replace function draagkracht_van_de_aanvraag() returns trigger language plpgsql set search_path = public, pg_temp as $$
   begin
     if not exists (
       select 1 from draagkrachtperiode p
         join inkomensaanvraag a on a.id = new.aanvraag
         left join inkomenspartner i on i.aanvraag = a.id
       where p.persoon = new.persoon and p.vanaf = new.vanaf
         and ((a.persoon = p.persoon and i.persoon is not distinct from p.partner)
           or (a.persoon = p.partner and i.persoon = p.persoon))) then
       raise exception 'deze draagkracht is niet van de mensen van de aanvraag (R-099)' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`,
  ...VAN_DE_AANVRAAG.flatMap((tabel) => [
    `alter table ${tabel} drop constraint if exists ${tabel}_van_de_inwoner`,
    `create or replace trigger ${tabel}_van_de_aanvraag before insert on ${tabel}
     for each row execute function draagkracht_van_de_aanvraag()`,
  ]),
  inLopendeTermijnen(RAADSBESLUIT, MET_ANTWOORD, false),
  zonderDossier(`select a.persoon from inkomensaanvraag a where a.id = _aanvraag
       union select i.persoon from inkomenspartner i where i.aanvraag = _aanvraag`),
  `do $$
   declare
     gemeente text := substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on inkomenspartner to %I', 'inkomen_' || gemeente);
     execute format('grant delete, select (aanvraag, persoon, koppelherkomst) on inkomenspartner to %I', 'vernietiger_' || gemeente);
     execute format('grant select (partner) on draagkrachtperiode to %I', 'vernietiger_' || gemeente);
   end
   $$`,
] as const;

// Een partner bij een aanvraag hoort bij een zaak, en een bedrag in de tabel `parameter` gaat nooit weg: terug kan alleen zolang ze er niet zijn.
const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.inkomenspartner') is not null then
       if exists (select 1 from inkomenspartner)
         or exists (select 1 from inkomensfeit where soort = ${TOESTEMMING})
         or exists (select 1 from inkomensaanvulling where ${TOESTEMMING} = any (stukken))
         or exists (select 1 from inkomensaanvraag where buiten_de_route && array[${REDENEN_PARTNER}])
         or exists (select 1 from draagkrachtperiode where to_jsonb(draagkrachtperiode) ->> 'partner' is not null)
         or exists (select 1 from parameter where naam in ('norm gehuwden', 'vermogensgrens gehuwden')) then
         raise exception 'er zijn aanvragen bijzondere bijstand met een partner, of bedragen voor een stel; die gaan niet weg (R-098)';
       end if;
     end if;
   end
   $$`,
  inLopendeTermijnen(MET_ANTWOORD, RAADSBESLUIT, true),
  zonderDossier(`select a.persoon from inkomensaanvraag a where a.id = _aanvraag`),
  ...VAN_DE_AANVRAAG.flatMap((tabel) => [
    `drop trigger if exists ${tabel}_van_de_aanvraag on ${tabel}`,
    `alter table ${tabel} drop constraint if exists ${tabel}_van_de_inwoner`,
    `alter table ${tabel} add constraint ${tabel}_van_de_inwoner foreign key (aanvraag, persoon) references inkomensaanvraag (id, persoon)`,
  ]),
  `drop function if exists draagkracht_van_de_aanvraag()`,
  VAN_EEN,
  `alter table draagkrachtperiode drop column if exists partner`,
  `alter table parameter drop constraint if exists parameter_soort_geldig`,
  `alter table parameter add constraint parameter_soort_geldig check ((naam, niveau, eenheid) in (${PARAMETERS}))`,
  ...stukken(''),
  ...eis('inkomensfeit', 'herkomst_geldig', `herkomst in ('inwoner', 'op papier', 'medewerker')`),
  ...feitwaarde('', ''),
  `alter table inkomensfeit drop column if exists toestemming`,
  ...buitenDeRoute(''),
  `drop table if exists inkomenspartner`,
  `drop function if exists inkomenspartner_bewaak()`,
] as const;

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
