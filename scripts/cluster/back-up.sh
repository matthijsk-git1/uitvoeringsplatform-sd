#!/bin/bash
# Back-up van de database van één gemeente in het lokale cluster, met pg_dump in het eigen
# formaat (ADR-0021), met een auditregel in die database. Alleen synthetische data. Gebruik:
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

naam=$(basename "$bestand")
[[ "$naam" =~ ^[A-Za-z0-9._-]+$ ]] || fout "bestandsnaam alleen met letters, cijfers, punt, - en _: $naam"
mkdir -p "$(dirname "$bestand")"

# Een back-up raadpleegt alle persoonsgegevens van de gemeente: eerst een auditregel, met de
# databaserol als actor (ADR-0012, aanvulling). Daarna pg_dump als beheerrol, buiten de API om.
in_postgres sh -c 'psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -c "$2"' _ "gemeente_$gemeente" \
  "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
   values ('$gemeente', current_user, 'raadplegen', 'database', 'gemeente_$gemeente', 'back-up naar $naam')" ||
  fout "auditregel voor de back-up van gemeente_$gemeente; geen back-up gemaakt"
in_postgres sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$1"' _ "gemeente_$gemeente" >"$bestand.deel" ||
  { rm -f "$bestand.deel"; fout "pg_dump van gemeente_$gemeente"; }
mv "$bestand.deel" "$bestand"
chmod 600 "$bestand"
echo "$bestand"
