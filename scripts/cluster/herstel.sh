#!/bin/bash
# Zet een back-up van back-up.sh terug in de database van één gemeente in het lokale cluster
# (ADR-0021). Vervangt de gegevens door de stand van de back-up, maar de audittrail groeit alleen
# (security.md, append-only; aanvulling op ADR-0021):
#   - de audit gaat eerst op slot: een auditregel die de app tijdens het herstel schrijft, wacht tot het
#     herstel klaar is en gaat niet verloren (aanvulling 2026-11-13);
#   - auditregels van na de back-up blijven staan;
#   - wijkt een auditregel af van de back-up, dan staat de versie uit de back-up er weer en meldt
#     het script hoeveel regels dat zijn;
#   - het herstel zelf krijgt een auditregel, met de databaserol als actor;
#   - de check op het actortype van vóór het herstel staat er weer. Een back-up van vóór migratie 0019
#     kent `inlog` niet; zonder dit weigert postgres de auditregels met `inlog` van na de back-up, en
#     lukt het herstel niet (ADR-0025, aanvulling 2026-11-12). Migratie 0019 draait daarna gewoon nog
#     eens: haar up slaagt ook als de check `inlog` al kent.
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
. scripts/cluster/herstel-sql.sh

gemeente="${1:-}"
bestand="${2:-}"
[ -n "$gemeente" ] && [ -n "$bestand" ] || fout "gebruik: herstel.sh <gemeente> <bestand>"
[ -s "$bestand" ] || fout "geen back-up in $bestand"
naam=$(basename "$bestand")
[[ "$naam" =~ ^[A-Za-z0-9._-]+$ ]] || fout "bestandsnaam alleen met letters, cijfers, punt, - en _: $naam"
controleer_context
controleer_gemeente "$gemeente"

# De SQL vóór en na de back-up (herstel-sql.sh): eerst de audit op slot en apart, na de back-up de
# bewaarde regels terug en het herstel in de audit.
voor=$(herstel_sql_voor)
na=$(herstel_sql_na "$gemeente" "$naam")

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
if echo "$uitvoer" | grep -qx 'check van voor het herstel terug'; then
  echo "ok: de back-up had een andere check op het actortype; de check van vóór het herstel staat er weer"
fi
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
