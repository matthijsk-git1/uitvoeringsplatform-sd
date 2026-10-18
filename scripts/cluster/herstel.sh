#!/bin/bash
# Zet een back-up van back-up.sh terug in de database van één gemeente in het lokale cluster
# (ADR-0021). Vervangt alles in die database, ook de audittrail, door de stand van de back-up; de
# andere gemeenten blijven ongemoeid. In één transactie: lukt het niet, dan blijft alles zoals
# het was. Gebruik:
#   bash scripts/cluster/herstel.sh <gemeente> <bestand>
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

gemeente="${1:-}"
bestand="${2:-}"
[ -n "$gemeente" ] && [ -n "$bestand" ] || fout "gebruik: herstel.sh <gemeente> <bestand>"
[ -s "$bestand" ] || fout "geen back-up in $bestand"
controleer_context
controleer_gemeente "$gemeente"

# De rollen en de database zelf staan niet in de back-up (cluster-niveau, init-script); de
# grants aan app_<gemeente> wel.
in_postgres_invoer sh -c 'pg_restore --clean --if-exists --single-transaction --exit-on-error -U "$POSTGRES_USER" -d "$1"' \
  _ "gemeente_$gemeente" <"$bestand" || fout "pg_restore in gemeente_$gemeente; niets veranderd"
echo "ok: gemeente_$gemeente teruggezet uit $bestand"
