#!/bin/bash
# Back-up van de database van één gemeente in het lokale cluster, met pg_dump in het eigen
# formaat (ADR-0021), met een auditregel in die database. Alleen synthetische data. Gebruik:
#   bash scripts/cluster/back-up.sh <gemeente> [bestand]
# Zonder bestand komt de back-up in $STAAT/back-ups/. Drukt het pad af op stdout, en de stand (de laatste
# migratie) op stderr. Met --inserts in plaats van COPY: herstel-cli voert de SQL uit met node-pg, en dat kan geen
# COPY (aanvulling 2026-11-14, LES-0014). Hoogstens honderd rijen per INSERT: het herstel heeft één INSERT tegelijk in het
# geheugen, en in de herstelpod past geen INSERT met duizend lange teksten (AUD-006).
# Alleen voor de eigenaar (dreigingsmodel verslag, VS3 stap 1): het bestand 600 vanaf het begin (umask),
# de map 700. Een map die niet van jou is of ruimer dan 700, weigert het script vóór er iets geschreven is.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

gemeente="${1:-}"
[ -n "$gemeente" ] || fout "gebruik: back-up.sh <gemeente> [bestand]"
bestand="${2:-$STAAT/back-ups/$gemeente-$(date +%Y%m%d-%H%M%S).dump}"
naam=$(basename "$bestand")
[[ "$naam" =~ ^[A-Za-z0-9._-]+$ ]] || fout "bestandsnaam alleen met letters, cijfers, punt, - en _: $naam"
controleer_back_upmap "$(dirname "$bestand")"
controleer_context
controleer_gemeente "$gemeente"

# Een back-up raadpleegt alle persoonsgegevens van de gemeente: eerst een auditregel, met de
# databaserol als actor (ADR-0012, aanvulling). Daarna pg_dump als beheerrol, buiten de API om.
# Het doel komt uit de gesloten lijst: `gegevens veiligstellen` (R-005, ADR-0035 BH7); de naam van de back-up en de
# stand staan in de handeling. Een migratienaam heeft alleen letters, cijfers en -.
stand=$(in_postgres sh -c 'psql -X -q -t -A -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -c "$2"' _ \
  "gemeente_$gemeente" "select coalesce(max(name), 'geen') from kysely_migration") ||
  fout "de stand van gemeente_$gemeente; geen back-up gemaakt"
[[ "$stand" =~ ^[a-z0-9-]+$ ]] || fout "onverwachte stand van gemeente_$gemeente: $stand"
in_postgres sh -c 'psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -c "$2"' _ "gemeente_$gemeente" \
  "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
   values ('$gemeente', current_user, 'back-up naar $naam, stand $stand', 'database', 'gemeente_$gemeente',
     'gegevens veiligstellen')" ||
  fout "auditregel voor de back-up van gemeente_$gemeente; geen back-up gemaakt"
in_postgres sh -c 'pg_dump -Fc --inserts --rows-per-insert=100 -U "$POSTGRES_USER" -d "$1"' _ "gemeente_$gemeente" \
  >"$bestand.deel" ||
  { rm -f "$bestand.deel"; fout "pg_dump van gemeente_$gemeente"; }
mv "$bestand.deel" "$bestand"
chmod 600 "$bestand" # tweede laag, naast de umask
echo "stand van de back-up: $stand" >&2
echo "$bestand"
