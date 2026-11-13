# De SQL rond het terugzetten in herstel.sh (ADR-0021, LES-0009, LES-0014). Apart, zodat
# scripts/ci/test-herstel-audit.sh dezelfde SQL zonder cluster kan toetsen.
# De SQL van pg_restore zet search_path leeg, dus overal met schema.
# shellcheck shell=bash

herstel_check_nu="select pg_catalog.pg_get_constraintdef(c.oid) from pg_catalog.pg_constraint c
  where c.conrelid = 'public.audit'::regclass and c.conname = 'audit_actortype_geldig'"

# Vóór de back-up: eerst de audit op slot, dan de huidige auditregels en de huidige check op het
# actortype apart (als er een audittabel is). Het slot (exclusive) laat lezen toe, maar een insert
# wacht tot het herstel klaar is. Zonder slot gaat een auditregel die de app schrijft tussen het
# apart zetten en het weggooien van audit door pg_restore --clean, verloren (aanvulling ADR-0021,
# 2026-11-13).
herstel_sql_voor() {
  echo "do \$\$ begin
  if to_regclass('public.audit') is not null then
    lock table public.audit in exclusive mode;
    create temp table audit_bewaard as select * from public.audit;
    create temp table audit_check as $herstel_check_nu;
  end if;
end \$\$;"
}

# Na de back-up: wat de back-up niet heeft terugzetten, het ID verder laten tellen, tellen wat
# afwijkt, de voorkeuren van na de back-up melden, en het herstel zelf in de audit. Een ID dat niet op
# een intern ID lijkt (9 cijfers zoals een BSN, of iets anders dan letters, cijfers, punt, - en _), toont
# het script niet. Argumenten: gemeente en de naam van het bestand; beide al gecontroleerd.
herstel_sql_na() {
  echo "create temp table if not exists audit_bewaard as select * from public.audit where false;
create temp table if not exists audit_check as select null::text as pg_get_constraintdef where false;
select 'check van voor het herstel terug' from pg_temp.audit_check b
  where b.pg_get_constraintdef is distinct from ($herstel_check_nu);
do \$\$ declare oud text := (select pg_get_constraintdef from pg_temp.audit_check); begin
  if oud is not null and oud is distinct from ($herstel_check_nu) then
    alter table public.audit drop constraint if exists audit_actortype_geldig;
    execute 'alter table public.audit add constraint audit_actortype_geldig ' || oud;
  end if;
end \$\$;
select 'afwijkend ' || count(*) from pg_temp.audit_bewaard b join public.audit a using (id)
  where row(a.*) is distinct from row(b.*);
select 'voorkeur ' || case when b.object_id ~ '^[A-Za-z0-9._-]+\$' and b.object_id !~ '^[0-9]{9}\$'
    then b.object_id else '(ID niet getoond)' end
  from pg_temp.audit_bewaard b
  where b.handeling = 'kennisgeving instellen' and b.objecttype = 'kennisgeving'
    and not exists (select 1 from public.audit a where a.id = b.id)
  group by b.object_id order by min(b.id);
with terug as (
  insert into public.audit select * from pg_temp.audit_bewaard b
  where not exists (select 1 from public.audit a where a.id = b.id) returning 1)
select 'bewaard ' || count(*) from terug;
select 'volgnummer ' || setval('public.audit_id_seq', (select coalesce(max(id), 1) from public.audit));
insert into public.audit (gemeente, actor, handeling, objecttype, object_id, doel)
  values ('$1', current_user, 'wijzigen', 'database', 'gemeente_$1', 'herstel uit $2');"
}
