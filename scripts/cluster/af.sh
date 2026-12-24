#!/bin/bash
# Gooit het lokale cluster weg: het kind-cluster, de registry met zijn inhoud, Fulcio en de TSA
# (ADR-0023) en de map met sleutels en certificaten (ADR-0021). Back-ups in die map blijven staan (AUD-008).
# Raakt niets anders.
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

if kind get clusters 2>/dev/null | grep -qx "$NAAM"; then
  kind delete cluster --name "$NAAM"
else
  echo "geen cluster $NAAM"
fi
# Voor down zijn de waarden niet nodig, maar compose eist ze in het bestand.
STAAT="$STAAT" GEBRUIKER=- FULCIO_CA_WACHTWOORD=- \
  docker compose -f infra/kind/sigstore/compose.yml down -v --remove-orphans
docker compose -f infra/kind/registry/compose.yml down -v --remove-orphans
echo "Cluster, registry, Fulcio en TSA weg; ook de sleutels en certificaten in $STAAT gaan weg."
wis_staat
