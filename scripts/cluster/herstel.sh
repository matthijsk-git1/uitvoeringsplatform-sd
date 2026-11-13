#!/bin/bash
# Zet een back-up van back-up.sh terug in de database van één gemeente in het lokale cluster
# (ADR-0021). Vervangt de gegevens door de stand van de back-up, maar de audittrail groeit alleen
# (security.md, append-only; aanvulling op ADR-0021):
#   - auditregels van na de back-up blijven staan;
#   - wijkt een auditregel af van de back-up, dan staat de versie uit de back-up er weer en meldt
#     het script hoeveel regels dat zijn;
#   - het herstel zelf krijgt een auditregel, met de databaserol als actor.
# Een voorkeur voor de kennisgeving per e-mail (adres, aan of uit; ADR-0031) die na de back-up veranderde,
# staat na het herstel weer zoals in de back-up. Het script zet die niet zelf terug, maar meldt wie het
# betreft: de personen met een auditregel 'kennisgeving instellen' die niet in de back-up staat. Alleen
# het persoons-ID, nooit een adres of BSN (dreigingsmodel kennisgeving, KG9).
# Alles in één transactie: lukt het niet, ook bij een kapotte back-up, dan blijft alles zoals het
# was. De andere gemeenten blijven ongemoeid. Gebruik:
#   bash scripts/cluster/herstel.sh <gemeente> <bestand>
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

gemeente="${1:-}"
bestand="${2:-}"
[ -n "$gemeente" ] && [ -n "$bestand" ] || fout "gebruik: herstel.sh <gemeente> <bestand>"
[ -s "$bestand" ] || fout "geen back-up in $bestand"
naam=$(basename "$bestand")
[[ "$naam" =~ ^[A-Za-z0-9._-]+$ ]] || fout "bestandsnaam alleen met letters, cijfers, punt, - en _: $naam"
controleer_context
controleer_gemeente "$gemeente"

# Vóór de back-up: de huidige auditregels apart (als er een audittabel is). De SQL van pg_restore
# zet search_path leeg, dus overal met schema.
voor="do \$\$ begin
  if to_regclass('public.audit') is not null then
    create temp table audit_bewaard as select * from public.audit;
  end if;
end \$\$;"
# Na de back-up: wat de back-up niet heeft terugzetten, het ID verder laten tellen, tellen wat
# afwijkt, de voorkeuren van na de back-up melden, en het herstel zelf in de audit. Een ID dat niet op
# een intern ID lijkt (9 cijfers zoals een BSN, of iets anders dan letters, cijfers, punt, - en _), toont
# het script niet.
na="create temp table if not exists audit_bewaard as select * from public.audit where false;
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
  values ('$gemeente', current_user, 'wijzigen', 'database', 'gemeente_$gemeente', 'herstel uit $naam');"

# pg_restore schrijft eerst naar een bestand in de pod (/tmp, een emptyDir), zodat een kapotte
# back-up faalt vóór psql iets uitvoert; psql voert dan alles in één transactie uit. De rollen en
# de database zelf staan niet in de back-up; de grants aan app_<gemeente> wel.
uitvoer=$(in_postgres_invoer sh -c '
  set -e
  sql=$(mktemp /tmp/herstel.XXXXXX)
  trap "rm -f \"$sql\"" EXIT
  pg_restore --clean --if-exists -f "$sql"
  { printf "%s\n" "$2"; cat "$sql"; printf "%s\n" "$3"; } |
    psql -X -q -t -A -v ON_ERROR_STOP=1 --single-transaction -U "$POSTGRES_USER" -d "$1" -f -
' _ "gemeente_$gemeente" "$voor" "$na" <"$bestand") || fout "herstel van gemeente_$gemeente uit $bestand; niets veranderd"

afwijkend=$(echo "$uitvoer" | sed -n 's/^afwijkend //p')
bewaard=$(echo "$uitvoer" | sed -n 's/^bewaard //p')
echo "ok: gemeente_$gemeente teruggezet uit $bestand"
echo "ok: ${bewaard:-?} auditregel(s) van na de back-up bewaard, plus een auditregel voor dit herstel"
if [ "${afwijkend:-0}" != 0 ]; then
  echo "LET OP: $afwijkend auditregel(s) wijken af van de back-up; nu staat de versie uit de back-up er"
fi
voorkeuren=$(echo "$uitvoer" | sed -n 's/^voorkeur //p')
if [ -n "$voorkeuren" ]; then
  echo "LET OP: $(echo "$voorkeuren" | wc -l | tr -d ' ') persoon/personen veranderden na de back-up hun voorkeur voor de"
  echo "kennisgeving per e-mail (adres, aan of uit). Nu geldt weer de voorkeur uit de back-up; het herstel zet die"
  echo "niet terug. Vraag hen de voorkeur opnieuw in te stellen. Persoons-ID's:"
  echo "$voorkeuren" | sed 's/^/  - /'
fi
