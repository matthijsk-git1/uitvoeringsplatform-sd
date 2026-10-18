#!/bin/bash
# Back-up van de database van één gemeente in het lokale cluster, met pg_dump in het eigen
# formaat (ADR-0021). Alleen synthetische data. Gebruik:
#   bash scripts/cluster/back-up.sh <gemeente> [bestand]
# Zonder bestand komt de back-up in $STAAT/back-ups/. Drukt het pad af op stdout.
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

gemeente="${1:-}"
[ -n "$gemeente" ] || fout "gebruik: back-up.sh <gemeente> [bestand]"
controleer_context
controleer_gemeente "$gemeente"
bestand="${2:-$STAAT/back-ups/$gemeente-$(date +%Y%m%d-%H%M%S).dump}"
mkdir -p "$(dirname "$bestand")"

# Als beheerrol, buiten de API om, en daarom niet in de audittrail (ADR-0012).
in_postgres sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$1"' _ "gemeente_$gemeente" >"$bestand.deel" ||
  { rm -f "$bestand.deel"; fout "pg_dump van gemeente_$gemeente"; }
mv "$bestand.deel" "$bestand"
chmod 600 "$bestand"
echo "$bestand"
