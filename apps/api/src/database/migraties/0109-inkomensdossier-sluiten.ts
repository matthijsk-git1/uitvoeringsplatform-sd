import { type Kysely, sql } from 'kysely';
import { NIET_VERVANGEN } from './0105-betaalstop.js';

// Een dossier bijzondere bijstand sluiten (R-071 in docs/context/inkomen/regels.md; ADR-0047, "Wat eruit volgt").
//
// - `inkomenssluiting`: de consulent sloot het dossier, met het laatste feit en de laatste betaalopdracht van dat moment. Alleen `inkomen_<gemeente>` leest en voegt
//   toe; niemand wijzigt of verwijdert.
// - `gesloten_inkomensdossier`: welke dossiers nu dicht zijn. Heropenen is geen handeling: komt er een feit of een betaalopdracht bij, of komt de betaling terug, dan
//   staat het dossier hier niet meer. Het sluit opnieuw met een eigen rij.
// - `betaling` heeft geen verwijzende sleutel. Het betaaljournaal overleeft een herstel, en deze rij komt uit de back-up (ADR-0049).
// - `inkomen_open_werk` (0092): bij een gesloten dossier ligt geen werk meer, zoals bij Jeugd (R-023, BH8).
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

const openWerk = (alleen: string) => `create or replace view inkomen_open_werk with (security_barrier = true) as
    select distinct a.team, t.consulent
    from inkomensaanvraag a
    join inkomenstoewijzing t on t.aanvraag = a.id
    where not exists (select 1 from inkomenstoewijzing l where l.aanvraag = t.aanvraag and l.nummer > t.nummer)${alleen}`;

/** `ook` is een andere manier waarop de laatste betaalopdracht klaar is (migratie 0112), `en` een eis die er later bij kwam (0116). */
export const geslotenDossier = (
  ook: string,
  en = '',
) => `create or replace view gesloten_inkomensdossier with (security_barrier = true) as
    select s.aanvraag, s.tijdstip as gesloten_op
    from inkomenssluiting s
    where not exists (select 1 from inkomenssluiting l where l.aanvraag = s.aanvraag and l.volgnummer > s.volgnummer)
      and not exists (select 1 from inkomensfeit f where f.aanvraag = s.aanvraag and f.volgnummer > s.feit)
      and not exists (select 1 from betaalopdracht o
        where o.aanvraag = s.aanvraag and o.kenmerk is distinct from s.betaling and ${NIET_VERVANGEN})
      and (s.betaling is null or coalesce((select a.soort from betaalantwoord a
        where a.kenmerk = s.betaling and a.soort <> 'niet bekend' order by a.volgnummer desc limit 1) = 'uitgevoerd', false)${ook})${en}`;

const STAPPEN_UP = [
  `create table if not exists inkomenssluiting (
    aanvraag text not null,
    volgnummer integer not null,
    feit integer not null,
    betaling text,
    actor text not null,
    tijdstip timestamptz not null,
    constraint inkomenssluiting_pkey primary key (aanvraag, volgnummer),
    constraint inkomenssluiting_volgnummer_geldig check (volgnummer >= 1),
    constraint inkomenssluiting_na_feit foreign key (aanvraag, feit) references inkomensfeit (aanvraag, volgnummer)
  )`,
  geslotenDossier(''),
  openWerk(` and not exists (select 1 from gesloten_inkomensdossier d where d.aanvraag = a.id)`),
  `do $$
   declare
     inkomen text := 'inkomen_' || substring(current_database() from '^gemeente_(.+)$');
   begin
     execute format('grant select, insert on inkomenssluiting to %I', inkomen);
     execute format('grant select on gesloten_inkomensdossier to %I', inkomen);
   end
   $$`,
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.inkomenssluiting') is not null then
       if exists (select 1 from inkomenssluiting) then
         raise exception 'er zijn gesloten dossiers bijzondere bijstand; de tabel gaat niet weg (R-071)';
       end if;
     end if;
   end
   $$`,
  openWerk(''),
  `drop view if exists gesloten_inkomensdossier`,
  `drop table if exists inkomenssluiting`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Een sluiting zegt vanaf wanneer het dossier bewaard blijft: terug kan alleen zolang er geen is.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
