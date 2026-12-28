import { type Kysely, sql } from 'kysely';
import { BETROKKENEN, LAATSTE, OM_REKENINGNUMMER_GEWEIGERD } from './0104-vervangende-betaalopdracht.js';
import { NIET_VERVANGEN } from './0105-betaalstop.js';
import { geslotenDossier } from './0109-inkomensdossier-sluiten.js';

// Een geweigerde betaling die de gemeente buiten het systeem deed (R-069 en R-071 in docs/context/inkomen/regels.md; ADR-0049, aanvulling 2026-12-27; V-I29).
//
// - `betaalafhandeling`: een uitkeringsadministrateur die niet bij de toekenning betrokken was, legt vast op welke dag de inwoner zijn geld kreeg, en hoe. Eén keer per
//   opdracht. Alleen als het financiële systeem haar weigerde en er geen vervangende opdracht kan komen (0104). Ze hoort bij het betaaljournaal en overleeft een herstel.
// - `gesloten_inkomensdossier` (0109): zo'n betaling telt als uitgevoerd.
// - Alleen `inkomen_<gemeente>` leest en voegt toe. Het betaalproces heeft haar niet nodig: het doet na een weigering niets meer.
//
// Herhaalbaar en zonder eigen transactie (LES-0014).

/** `bekendmaking` is de tabel of de view met de dag waarop het besluit bekend werd; migratie 0115 leest de geldende dag. */
export const bewaakAfhandeling = (bekendmaking: string) =>
  `create or replace function betaalafhandeling_bewaak() returns trigger language plpgsql set search_path = public, pg_temp as $$
   declare
     opdracht betaalopdracht%rowtype;
   begin
     perform pg_advisory_xact_lock(hashtextextended('betaling:' || new.kenmerk, 0));
     select * into opdracht from betaalopdracht o where o.kenmerk = new.kenmerk;
     if ${LAATSTE('soort', 'new.kenmerk')} is distinct from 'geweigerd' or ${OM_REKENINGNUMMER_GEWEIGERD('new.kenmerk')}
         or not exists (select 1 from betaalopdracht o where o.kenmerk = new.kenmerk and ${NIET_VERVANGEN}) then
       raise exception 'afhandelen kan alleen als de betaling is geweigerd en niet te vervangen is (ADR-0049)' using errcode = 'check_violation';
     end if;
     if not exists (select 1 from ${bekendmaking} k where k.aanvraag = opdracht.aanvraag and k.volgnummer = opdracht.besluit
         and new.betaald_op between k.bekendgemaakt_op and (new.tijdstip at time zone 'Europe/Amsterdam')::date) then
       raise exception 'de dag van betalen ligt tussen de bekendmaking en vandaag' using errcode = 'check_violation';
     end if;
     if new.actor in (${BETROKKENEN}) then
       raise exception 'wie voorbereidde of vaststelde, handelt de betaling niet af (R-069)' using errcode = 'check_violation';
     end if;
     return new;
   end
   $$`;

/** Een afgehandelde betaling telt bij het sluiten als uitgevoerd. */
export const OOK_BUITEN_HET_SYSTEEM = ` or exists (select 1 from betaalafhandeling b where b.kenmerk = s.betaling)`;

const STAPPEN_UP = [
  `create table if not exists betaalafhandeling (
    kenmerk text not null,
    betaald_op date not null,
    toelichting text not null,
    actor text not null,
    rol text not null,
    tijdstip timestamptz not null,
    constraint betaalafhandeling_pkey primary key (kenmerk),
    constraint betaalafhandeling_bij_opdracht foreign key (kenmerk) references betaalopdracht (kenmerk),
    constraint betaalafhandeling_toelichting_geldig check (btrim(toelichting) <> '' and char_length(toelichting) <= 2000),
    constraint betaalafhandeling_rol_geldig check (rol = 'uitkeringsadministrateur')
  )`,
  bewaakAfhandeling('inkomensbekendmaking'),
  `create or replace trigger betaalafhandeling_bewaak before insert on betaalafhandeling
     for each row execute function betaalafhandeling_bewaak()`,
  geslotenDossier(OOK_BUITEN_HET_SYSTEEM),
  `do $$
   begin
     execute format('grant select, insert on betaalafhandeling to %I', 'inkomen_' || substring(current_database() from '^gemeente_(.+)$'));
   end
   $$`,
] as const;

const STAPPEN_DOWN = [
  `do $$
   begin
     if to_regclass('public.betaalafhandeling') is not null then
       if exists (select 1 from betaalafhandeling) then
         raise exception 'er is een betaling buiten het systeem vastgelegd; het betaaljournaal gaat niet weg (ADR-0049)';
       end if;
     end if;
   end
   $$`,
  geslotenDossier(''),
  `drop table if exists betaalafhandeling`,
  `drop function if exists betaalafhandeling_bewaak()`,
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Kysely schrijft Kysely<any> voor in migraties (https://kysely.dev/docs/migrations)
export async function up(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_UP) await sql.raw(stap).execute(db);
}

// Een afhandeling is het enige bewijs dat de inwoner zijn geld kreeg: terug kan alleen zolang er geen is.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- zie up()
export async function down(db: Kysely<any>): Promise<void> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze migratie, geen invoer
  for (const stap of STAPPEN_DOWN) await sql.raw(stap).execute(db);
}
