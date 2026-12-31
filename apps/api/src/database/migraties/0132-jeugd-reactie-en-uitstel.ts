import { type Kysely, sql } from 'kysely';

// Eerst laten reageren, en uitstel met instemming, bij Jeugd (R-094 in docs/context/jeugd/regels.md; ADR-0055). Zoals 0130 bij de Wmo.
//
// - `jeugdreactieverzoek`: welke gegevens afwijken van wat de ouder zelf gaf, tot en met welke dag hij kan reageren, en hoe de vraag hem bereikte.
//   Meer dan één per aanvraag kan; de laatste telt.
// - `jeugdreactie`: wat de ouder zei, wanneer en hoe; hoogstens één per vraag.
// - `jeugdbeslisuitstel`: uitstel waarmee de ouder schriftelijk instemde (B-007 art. 4:15 lid 2 onder a). De dagen tellen in de beslistermijn (R-038).
// - `jeugdbericht`: een nieuwe soort `reactie gevraagd`; `datum` is de laatste dag om te reageren. Van deze soort kan er meer dan één zijn.
// - De functie `lopende_termijnen` van migratie 0121 geeft ook het aantal dagen uitstel, bij de Wmo en bij Jeugd. Anders rekent de beheerder met een
//   einde dat te vroeg ligt (R-077). Een dag in twee perioden telt één keer, zoals in `afwijzen/domain/uitstel.ts`.
//
// De app-rol leest en voegt toe, en wijzigt niets. De vernietiger blijft bij Jeugd (R-046) buiten deze tabellen.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const NIEUWE_TABELLEN = ['jeugdreactieverzoek', 'jeugdreactie', 'jeugdbeslisuitstel'] as const;
const VANDAAG = `(now() at time zone 'Europe/Amsterdam')::date`;

const dagenUitstel = (tabel: 'beslisuitstel' | 'jeugdbeslisuitstel') =>
  `(select count(distinct d.dag)::int from public.${tabel} u
      cross join lateral generate_series(u.eerste_dag::timestamp, u.laatste_dag::timestamp, interval '1 day') d (dag) where u.aanvraag = a.id)`;

// De functie van migratie 0121. Een ander antwoord vraagt een nieuwe functie, en die krijgt haar recht opnieuw.
const LOPENDE_TERMIJNEN = (metUitstel: boolean) => [
  `drop function if exists lopende_termijnen(text)`,
  `create function lopende_termijnen(_termijn text)
     returns table (begindag date, gevraagd_op date, uiterlijk date, aangevuld_op date, aantal integer${metUitstel ? ', dagen_uitstel integer' : ''})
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
  ), lopend as (
    select 'wmo-onderzoek' as termijn, m.meldingsdatum as begindag, null::date as gevraagd_op, null::date as uiterlijk, null::date as aangevuld_op, 0 as dagen_uitstel
    from public.melding m
    where m.status <> 'afgerond' and not exists (select 1 from public.aanvraag a where a.melding = m.id)
      and not exists (select 1 from public.verslagversie vv join public.verslag v on v.id = vv.verslag where v.melding = m.id)
    union all
    select 'wmo-beslissen', a.aanvraagdatum, null, null, null, ${metUitstel ? dagenUitstel('beslisuitstel') : '0'}
    from public.aanvraag a join public.melding m on m.id = a.melding
    where m.status <> 'afgerond'
    union all
    select 'jeugd-beslissen', a.datum_van_ontvangst, null, null, null, ${metUitstel ? dagenUitstel('jeugdbeslisuitstel') : '0'}
    from public.jeugdaanvraag a
    where not exists (select 1 from public.jeugdsluiting s where s.aanvraag = a.id)
      and not exists (select 1 from public.jeugdbesluit b left join public.jeugdbesluit_verzending z on z.aanvraag = b.aanvraag
        where b.aanvraag = a.id and (b.kanaal <> 'post' or z.verzonden_op is not null))
    union all
    select 'inkomen-beslissen', a.datum_van_ontvangst, v.gevraagd_op, v.uiterlijk, v.aangevuld_op, 0
    from public.inkomensaanvraag a left join aanvulling v on v.aanvraag = a.id
    where not exists (select 1 from public.gesloten_inkomensdossier d where d.aanvraag = a.id)
      and not exists (select 1 from public.inkomensbekendmaking k where k.aanvraag = a.id)
  )
  select l.begindag, l.gevraagd_op, l.uiterlijk, l.aangevuld_op, count(*)::int${metUitstel ? ', l.dagen_uitstel' : ''}
  from lopend l where l.termijn = _termijn group by l.begindag, l.gevraagd_op, l.uiterlijk, l.aangevuld_op, l.dagen_uitstel
   $$`,
  `revoke all on function lopende_termijnen(text) from public`,
  `do $$
   begin
     execute format('grant execute on function lopende_termijnen(text) to %I', 'teambeheer_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
];

const OPDRACHTEN = [
  `create table if not exists jeugdreactieverzoek (
    aanvraag text not null references jeugdaanvraag (id),
    volgnummer integer not null,
    afwijking text not null,
    gevraagd_op date not null,
    uiterlijk date not null,
    kanaal text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint jeugdreactieverzoek_pk primary key (aanvraag, volgnummer),
    constraint jeugdreactieverzoek_volgnummer_geldig check (volgnummer >= 1),
    constraint jeugdreactieverzoek_afwijking_gevuld check (char_length(btrim(afwijking)) > 0),
    constraint jeugdreactieverzoek_kanaal_geldig check (kanaal in ('portaal', 'post')),
    constraint jeugdreactieverzoek_dag_van_vragen check (gevraagd_op = (tijdstip at time zone 'Europe/Amsterdam')::date),
    constraint jeugdreactieverzoek_tijd_om_te_reageren check (uiterlijk > gevraagd_op)
  )`,
  `create table if not exists jeugdreactie (
    aanvraag text not null,
    volgnummer integer not null,
    gereageerd_op date not null,
    weg text not null,
    inhoud text not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint jeugdreactie_pk primary key (aanvraag, volgnummer),
    constraint jeugdreactie_fk foreign key (aanvraag, volgnummer) references jeugdreactieverzoek (aanvraag, volgnummer),
    constraint jeugdreactie_weg_geldig check (weg in ('brief', 'e-mail', 'telefoon', 'balie')),
    constraint jeugdreactie_inhoud_gevuld check (char_length(btrim(inhoud)) > 0),
    constraint jeugdreactie_niet_in_de_toekomst check (gereageerd_op <= (tijdstip at time zone 'Europe/Amsterdam')::date)
  )`,
  `create table if not exists jeugdbeslisuitstel (
    aanvraag text not null references jeugdaanvraag (id),
    volgnummer integer not null,
    ingestemd_op date not null,
    weg text not null,
    eerste_dag date not null,
    laatste_dag date not null,
    actor text not null,
    tijdstip timestamptz not null,
    constraint jeugdbeslisuitstel_pk primary key (aanvraag, volgnummer),
    constraint jeugdbeslisuitstel_volgnummer_geldig check (volgnummer >= 1),
    constraint jeugdbeslisuitstel_weg_geldig check (weg in ('brief', 'e-mail')),
    constraint jeugdbeslisuitstel_niet_in_de_toekomst
      check (ingestemd_op <= (tijdstip at time zone 'Europe/Amsterdam')::date),
    constraint jeugdbeslisuitstel_na_instemming check (eerste_dag >= ingestemd_op),
    constraint jeugdbeslisuitstel_einde_na_begin check (laatste_dag >= eerste_dag)
  )`,
  `alter table jeugdbericht drop constraint if exists jeugdbericht_soort_geldig`,
  `alter table jeugdbericht add constraint jeugdbericht_soort_geldig
    check (soort in ('ontvangstbevestiging', 'besluit', 'aanvraag ingetrokken', 'reactie gevraagd'))`,
  `alter table jeugdbericht drop constraint if exists jeugdbericht_een_per_soort`,
  `create unique index if not exists jeugdbericht_een_per_soort on jeugdbericht (aanvraag, soort) where soort <> 'reactie gevraagd'`,
  `create index if not exists jeugdbericht_aanvraag on jeugdbericht (aanvraag)`,
  `do $$
   begin
     execute format('grant select, insert on ${NIEUWE_TABELLEN.join(', ')} to %I',
       'app_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
  ...LOPENDE_TERMIJNEN(true),
];

// Terug kan alleen zolang er niets is gevraagd en er geen uitstel is: dat zou anders stil verdwijnen, en de beslistermijn zou weer korter zijn. Een
// bericht `reactie gevraagd` ontstaat alleen met een vraag.
const TERUG = [
  `do $$
   declare
     tabel text;
     gevuld boolean;
   begin
     foreach tabel in array array['jeugdreactieverzoek', 'jeugdbeslisuitstel'] loop
       if to_regclass('public.' || tabel) is not null then
         execute format('select exists (select 1 from %I)', tabel) into gevuld;
         if gevuld then
           raise exception 'er is een reactie gevraagd of uitstel vastgelegd bij jeugdhulp; de tabellen gaan niet weg';
         end if;
       end if;
     end loop;
   end
   $$`,
  ...LOPENDE_TERMIJNEN(false),
  `drop table if exists jeugdreactie`,
  `drop table if exists jeugdreactieverzoek`,
  `drop table if exists jeugdbeslisuitstel`,
  `drop index if exists jeugdbericht_aanvraag`,
  `do $$
   begin
     if not exists (select from pg_constraint where conname = 'jeugdbericht_een_per_soort') then
       drop index if exists jeugdbericht_een_per_soort;
       alter table jeugdbericht add constraint jeugdbericht_een_per_soort unique (aanvraag, soort);
     end if;
   end
   $$`,
  `alter table jeugdbericht drop constraint if exists jeugdbericht_soort_geldig`,
  `alter table jeugdbericht add constraint jeugdbericht_soort_geldig
    check (soort in ('ontvangstbevestiging', 'besluit', 'aanvraag ingetrokken'))`,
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
