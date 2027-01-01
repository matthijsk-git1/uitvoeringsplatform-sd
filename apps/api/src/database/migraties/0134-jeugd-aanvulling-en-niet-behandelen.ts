import { type Kysely, sql } from 'kysely';

// Aanvulling vragen en niet behandelen bij Jeugd (R-094 in docs/context/jeugd/regels.md; ADR-0055). Zoals 0133 bij de Wmo.
//
// - `jeugdaanvulverzoek`: welke stukken er ontbreken, in de woorden van de consulent, tot en met welke dag de ouder ze kan geven, en hoe de vraag hem
//   bereikte. De beslistermijn staat stil zolang de gemeente wacht (B-007 art. 4:15 lid 1 onder a). Meer dan één kan alleen als de vorige brief nooit
//   openging, want dan kreeg de ouder haar niet; de laatste telt.
// - `jeugdaanvulontvangst`: op welke dag en hoe een stuk binnenkwam; hoogstens één keer per stuk. `stuk` is de plek in `stukken`, vanaf 1.
// - `jeugdbericht`: een nieuwe soort `aanvulling gevraagd`; `datum` is de laatste dag om aan te vullen.
// - `jeugdbesluitconcept`: een derde uitkomst, `niet behandelen` (art. 4:5). Ze heeft geen gegevens van een afwijzing of een toekenning.
// - Een index op `jeugdbevoegdheid` voor de dag waarop een brief met de vraag voor het eerst openging: vanaf dan staat de termijn stil (R-094).
// - De functie `lopende_termijnen` van migratie 0132 geeft ook bij de Wmo en Jeugd de aanvulling, en de perioden van uitstel zelf in plaats van hun aantal
//   dagen. Een dag kan in het uitstel én in het wachten op stukken vallen en telt dan één keer; dat rekent het domein uit (R-077 van wmo-melding).
//
// De app-rol leest en voegt toe, en wijzigt niets. De vernietiger blijft bij Jeugd (R-046) buiten deze tabellen.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const NIEUWE_TABELLEN = ['jeugdaanvulverzoek', 'jeugdaanvulontvangst'] as const;
const VANDAAG = `(now() at time zone 'Europe/Amsterdam')::date`;

type Uitsteltabel = 'beslisuitstel' | 'jeugdbeslisuitstel';
const dagenUitstel = (tabel: Uitsteltabel) =>
  `(select count(distinct d.dag)::int from public.${tabel} u
      cross join lateral generate_series(u.eerste_dag::timestamp, u.laatste_dag::timestamp, interval '1 day') d (dag) where u.aanvraag = a.id)`;
const periodenVanUitstel = (tabel: Uitsteltabel) =>
  `coalesce((select jsonb_agg(jsonb_build_object('eersteDag', u.eerste_dag, 'laatsteDag', u.laatste_dag) order by u.volgnummer)
      from public.${tabel} u where u.aanvraag = a.id), '[]'::jsonb)`;

// De dag waarop alles er was; leeg als er nog iets ontbreekt. Een brief telt bij Jeugd vanaf de eerste dag dat ze openging, en tot die tijd niet.
const AANGEVULD = (waar: string) =>
  `(select case when count(*) = cardinality(v.stukken) then max(o.ontvangen_op) end from ${waar})`;
const AANVULLINGEN = `, aanvulling_wmo as (
    select v.aanvraag, v.gevraagd_op, v.uiterlijk, ${AANGEVULD('public.aanvulontvangst o where o.aanvraag = v.aanvraag')} as aangevuld_op
    from public.aanvulverzoek v
  ), aanvulling_jeugd as (
    select v.aanvraag, d.dag as gevraagd_op, v.uiterlijk,
      ${AANGEVULD('public.jeugdaanvulontvangst o where o.aanvraag = v.aanvraag and o.volgnummer = v.volgnummer')} as aangevuld_op
    from public.jeugdaanvulverzoek v
      cross join lateral (select case when v.kanaal = 'portaal' then v.gevraagd_op else (
        select min((b.tijdstip at time zone 'Europe/Amsterdam')::date) from public.jeugdbevoegdheid b
        where b.aanvraag = v.aanvraag and b.handeling = 'aanvulbrief openen' and b.uitkomst = 'bevoegd' and b.tijdstip >= v.tijdstip) end as dag) d
    where d.dag is not null
      and not exists (select 1 from public.jeugdaanvulverzoek later where later.aanvraag = v.aanvraag and later.volgnummer > v.volgnummer)
  )`;
const VRAAG = 'v.gevraagd_op, v.uiterlijk, v.aangevuld_op';

// Een ander antwoord vraagt een nieuwe functie, en die krijgt haar recht opnieuw.
const LOPENDE_TERMIJNEN = (metAanvulling: boolean) => {
  const geen = metAanvulling ? `'[]'::jsonb` : '0';
  const uitstel = metAanvulling ? periodenVanUitstel : dagenUitstel;
  return [
    `drop function if exists lopende_termijnen(text)`,
    `create function lopende_termijnen(_termijn text)
     returns table (begindag date, gevraagd_op date, uiterlijk date, aangevuld_op date, aantal integer, ${metAanvulling ? 'uitstel jsonb' : 'dagen_uitstel integer'})
   language sql
   stable
   security definer
   set search_path = pg_catalog, public
   as $$
  with stuk as (
    select d.aanvraag, d.soort, (d.toegevoegd_op at time zone 'Europe/Amsterdam')::date as dag, d.toegevoegd_op as tijdstip from public.inkomensdocument d
    union all
    select o.aanvraag, o.soort, o.ontvangen_op, o.tijdstip from public.inkomensontvangst o
    union all
    select f.aanvraag, 'besluit van de Raad', f.bekend_op, f.vastgelegd_op from public.inkomensfeit f where f.soort = 'eigen bijdrage'
  ), aanvulling as (
    select v.aanvraag, v.gevraagd_op, v.uiterlijk,
      (select case when count(*) = count(e.dag) then greatest(max(e.dag), v.gevraagd_op) end
        from unnest(v.stukken) as nodig(soort)
        cross join lateral (select min(s.dag) as dag from stuk s where s.aanvraag = v.aanvraag and s.soort = nodig.soort
          and s.tijdstip >= v.tijdstip and s.dag <= ${VANDAAG}) e) as aangevuld_op
    from public.inkomensaanvulling v
  )${metAanvulling ? AANVULLINGEN : ''}, lopend as (
    select 'wmo-onderzoek' as termijn, m.meldingsdatum as begindag, null::date as gevraagd_op, null::date as uiterlijk, null::date as aangevuld_op, ${geen} as uitstel
    from public.melding m
    where m.status <> 'afgerond' and not exists (select 1 from public.aanvraag a where a.melding = m.id)
      and not exists (select 1 from public.verslagversie vv join public.verslag v on v.id = vv.verslag where v.melding = m.id)
    union all
    select 'wmo-beslissen', a.aanvraagdatum, ${metAanvulling ? VRAAG : 'null, null, null'}, ${uitstel('beslisuitstel')}
    from public.aanvraag a join public.melding m on m.id = a.melding${metAanvulling ? ' left join aanvulling_wmo v on v.aanvraag = a.id' : ''}
    where m.status <> 'afgerond'
    union all
    select 'jeugd-beslissen', a.datum_van_ontvangst, ${metAanvulling ? VRAAG : 'null, null, null'}, ${uitstel('jeugdbeslisuitstel')}
    from public.jeugdaanvraag a${metAanvulling ? ' left join aanvulling_jeugd v on v.aanvraag = a.id' : ''}
    where not exists (select 1 from public.jeugdsluiting s where s.aanvraag = a.id)
      and not exists (select 1 from public.jeugdbesluit b left join public.jeugdbesluit_verzending z on z.aanvraag = b.aanvraag
        where b.aanvraag = a.id and (b.kanaal <> 'post' or z.verzonden_op is not null))
    union all
    select 'inkomen-beslissen', a.datum_van_ontvangst, v.gevraagd_op, v.uiterlijk, v.aangevuld_op, ${geen}
    from public.inkomensaanvraag a left join aanvulling v on v.aanvraag = a.id
    where not exists (select 1 from public.gesloten_inkomensdossier d where d.aanvraag = a.id)
      and not exists (select 1 from public.inkomensbekendmaking k where k.aanvraag = a.id)
  )
  select l.begindag, l.gevraagd_op, l.uiterlijk, l.aangevuld_op, count(*)::int, l.uitstel
  from lopend l where l.termijn = _termijn group by l.begindag, l.gevraagd_op, l.uiterlijk, l.aangevuld_op, l.uitstel
   $$`,
    `revoke all on function lopende_termijnen(text) from public`,
    `do $$
   begin
     execute format('grant execute on function lopende_termijnen(text) to %I', 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
  ];
};

const LEEG_BIJ_EEN_TOEKENNING =
  'num_nonnulls(afwijzingsgronden, gevraagd, gevraagd_op, steunt_op_afwijkende_gegevens) = 0';
const LEEG_BIJ_EEN_AFWIJZING = `num_nonnulls(aanbieder, ingangsdatum, einddatum, omvang_volume, omvang_eenheid, omvang_frequentie,
  reden_niet_via_berichtenverkeer, telefoon_ouder) = 0`;
const SOORTEN = `'ontvangstbevestiging', 'besluit', 'aanvraag ingetrokken', 'reactie gevraagd'`;

/** De checks van 0131 en 0132, met of zonder wat deze migratie erbij zet. */
const checks = (metAanvulling: boolean) => [
  `alter table jeugdbesluitconcept drop constraint if exists jeugdbesluitconcept_past_bij_uitkomst`,
  `alter table jeugdbesluitconcept add constraint jeugdbesluitconcept_past_bij_uitkomst check (case uitkomst
    when 'toekenning' then ${LEEG_BIJ_EEN_TOEKENNING}
    ${metAanvulling ? `when 'niet behandelen' then ${LEEG_BIJ_EEN_TOEKENNING} and ${LEEG_BIJ_EEN_AFWIJZING}` : ''}
    when 'afwijzing' then
      num_nulls(afwijzingsgronden, gevraagd_op) = 0
      and afwijzingsgronden <@ array['eigen mogelijkheden', 'andere wet', 'andere gemeente', 'werkt niet mee']
      and ('werkt niet mee' = any(afwijzingsgronden) or (gevraagd is null and cardinality(gevraagd_op) = 0))
      and ${LEEG_BIJ_EEN_AFWIJZING}
    else false end)`,
  `alter table jeugdbericht drop constraint if exists jeugdbericht_soort_geldig`,
  `alter table jeugdbericht add constraint jeugdbericht_soort_geldig
    check (soort in (${SOORTEN}${metAanvulling ? `, 'aanvulling gevraagd'` : ''}))`,
];

const OPDRACHTEN = [
  `create table if not exists jeugdaanvulverzoek (
    aanvraag text not null references jeugdaanvraag (id),
    volgnummer integer not null,
    stukken text[] not null,
    gevraagd_op date not null,
    uiterlijk date not null,
    kanaal text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint jeugdaanvulverzoek_pk primary key (aanvraag, volgnummer),
    constraint jeugdaanvulverzoek_volgnummer_geldig check (volgnummer >= 1),
    constraint jeugdaanvulverzoek_stukken_gevuld check (cardinality(stukken) between 1 and 10 and array_position(stukken, null) is null
      and array_position(stukken, '') is null),
    constraint jeugdaanvulverzoek_kanaal_geldig check (kanaal in ('portaal', 'post')),
    constraint jeugdaanvulverzoek_dag_van_vragen check (gevraagd_op = (tijdstip at time zone 'Europe/Amsterdam')::date),
    constraint jeugdaanvulverzoek_tijd_om_aan_te_vullen check (uiterlijk > gevraagd_op)
  )`,
  `create table if not exists jeugdaanvulontvangst (
    aanvraag text not null,
    volgnummer integer not null,
    stuk integer not null,
    ontvangen_op date not null,
    weg text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint jeugdaanvulontvangst_pk primary key (aanvraag, volgnummer, stuk),
    constraint jeugdaanvulontvangst_fk foreign key (aanvraag, volgnummer) references jeugdaanvulverzoek (aanvraag, volgnummer),
    constraint jeugdaanvulontvangst_stuk_geldig check (stuk between 1 and 10),
    constraint jeugdaanvulontvangst_weg_geldig check (weg in ('brief', 'e-mail', 'telefoon', 'balie')),
    constraint jeugdaanvulontvangst_niet_in_de_toekomst check (ontvangen_op <= (tijdstip at time zone 'Europe/Amsterdam')::date)
  )`,
  `create index if not exists jeugdbevoegdheid_aanvulbrief on jeugdbevoegdheid (aanvraag) where handeling = 'aanvulbrief openen'`,
  ...checks(true),
  `do $$
   begin
     execute format('grant select, insert on ${NIEUWE_TABELLEN.join(', ')} to %I',
       'app_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
  ...LOPENDE_TERMIJNEN(true),
];

// Terug kan alleen zolang er niets is gevraagd: dat zou anders stil verdwijnen, en de beslistermijn zou weer korter zijn. Zonder vraag is er ook geen
// bericht `aanvulling gevraagd` en geen concept om niet te behandelen.
const TERUG = [
  `do $$
   declare
     gevuld boolean;
   begin
     if to_regclass('public.jeugdaanvulverzoek') is not null then
       execute 'select exists (select 1 from jeugdaanvulverzoek)' into gevuld;
       if gevuld then
         raise exception 'er is om een aanvulling gevraagd bij jeugdhulp; de tabellen gaan niet weg';
       end if;
     end if;
   end
   $$`,
  ...LOPENDE_TERMIJNEN(false),
  `drop table if exists jeugdaanvulontvangst`,
  `drop table if exists jeugdaanvulverzoek`,
  `drop index if exists jeugdbevoegdheid_aanvulbrief`,
  ...checks(false),
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of OPDRACHTEN) await sql.raw(opdracht).execute(db);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const opdracht of TERUG) await sql.raw(opdracht).execute(db);
}
