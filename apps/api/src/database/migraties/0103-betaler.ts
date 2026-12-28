import { type Kysely, sql } from 'kysely';

// De rol van het betaalproces (R-069 in docs/context/inkomen/regels.md; ADR-0049, ADR-0050). `betaler_<gemeente>` leest twee views en geen enkele tabel, en
// voegt alleen een poging, een antwoord en een auditregel toe. Een aanvraag, een besluit of een beslissing ziet ze niet, en vrijgeven kan ze niet.
//
// - `betaling_voor_betaler`: hoe het staat met elke opdracht waar het proces iets mee moet: vrijgegeven, of al eens aangeboden. Zonder naam, nummer en bedrag. Wat
//   geweigerd of teruggeboekt is, staat er niet in. Wat is uitgevoerd wel, want zo'n betaling kan nog terugkomen.
// - `betaling_om_aan_te_bieden`: de naam, het rekeningnummer en het bedrag, alleen zolang de opdracht mag worden aangeboden. Zodra er een poging staat, is de
//   rij weg.
//
// De voorwaarden zijn die van de trigger op `betaalpoging` (migratie 0102). Die blijft de grens; de view voorkomt een vergeefse poging.
//
// Up weigert als de rol ontbreekt, zoals 0086: draai dan eerst het commando `rollen`. Herhaalbaar en zonder eigen transactie (LES-0014).

const STAPPEN_UP = [
  `create or replace view betaling_voor_betaler with (security_barrier = true) as
    select o.kenmerk,
      coalesce((select max(p.nummer) from betaalpoging p where p.kenmerk = o.kenmerk), 0) as pogingen,
      coalesce((select max(a.volgnummer) from betaalantwoord a where a.kenmerk = o.kenmerk), 0) as antwoorden,
      array(select a.soort from betaalantwoord a where a.kenmerk = o.kenmerk and a.soort <> 'niet bekend' order by a.volgnummer) as standen,
      exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk and a.soort = 'niet bekend'
        and a.poging = (select max(p.nummer) from betaalpoging p where p.kenmerk = o.kenmerk)) as niet_bekend,
      (select max(a.ontvangen_op) from betaalantwoord a where a.kenmerk = o.kenmerk and a.soort = 'uitgevoerd') as uitgevoerd_op,
      v.tijdstip as vrijgegeven_op
    from betaalopdracht o
    left join betaalvrijgave v on v.kenmerk = o.kenmerk
      and v.rekening = (select max(r.volgnummer) from betaalrekening r where r.kenmerk = o.kenmerk)
    where (v.kenmerk is not null
        or exists (select 1 from betaalpoging p where p.kenmerk = o.kenmerk)
        or exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk))
      and not exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk and a.soort in ('geweigerd', 'teruggeboekt'))`,
  `create or replace view betaling_om_aan_te_bieden with (security_barrier = true) as
    select o.kenmerk, r.volgnummer as rekening, r.rekeningnummer, o.naam, o.bedrag
    from betaalopdracht o
    join betaalrekening r on r.kenmerk = o.kenmerk
      and r.volgnummer = (select max(n.volgnummer) from betaalrekening n where n.kenmerk = o.kenmerk)
    join betaalvrijgave v on v.kenmerk = r.kenmerk and v.rekening = r.volgnummer
    join inkomensbekendmaking k on k.aanvraag = o.aanvraag and k.volgnummer = o.besluit
    where not exists (select 1 from betaalantwoord a where a.kenmerk = o.kenmerk and a.soort <> 'niet bekend')
      and not exists (select 1 from betaalpoging p where p.kenmerk = o.kenmerk
        and not exists (select 1 from betaalbeslissing b where b.kenmerk = p.kenmerk and b.poging = p.nummer))`,
  `do $$
   declare
     betaler text := 'betaler_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if not exists (select from pg_roles where rolname = betaler) then
       raise exception 'rol % ontbreekt: draai eerst het commando "rollen --voer-uit" van de API (ADR-0050)', betaler;
     end if;
     execute format('grant select on betaling_voor_betaler, betaling_om_aan_te_bieden to %I', betaler);
     execute format('grant insert on betaalpoging, betaalantwoord, audit to %I', betaler);
     execute format('grant usage on sequence audit_id_seq to %I', betaler);
   end
   $$`,
] as const;

const STAPPEN_DOWN = [
  `do $$
   declare
     betaler text := 'betaler_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     if exists (select from pg_roles where rolname = betaler) then
       execute format('revoke all on audit from %I', betaler);
       execute format('revoke all on sequence audit_id_seq from %I', betaler);
       if to_regclass('public.betaalpoging') is not null then
         execute format('revoke all on betaalpoging, betaalantwoord from %I', betaler);
       end if;
     end if;
   end
   $$`,
  `drop view if exists betaling_om_aan_te_bieden, betaling_voor_betaler`,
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
