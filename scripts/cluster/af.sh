#!/bin/bash
# Gooit het lokale cluster weg: het kind-cluster, de registry met zijn inhoud en de map met
# sleutels en certificaten (ADR-0021). Raakt niets anders.
set -euo pipefail
cd "$(dirname "$0")/../.."

NAAM=uitvoeringsplatform
tmp="${TMPDIR:-/tmp}"
STAAT="${STAAT:-${tmp%/}/uitvoeringsplatform-cluster}"

if kind get clusters 2>/dev/null | grep -qx "$NAAM"; then
  kind delete cluster --name "$NAAM"
else
  echo "geen cluster $NAAM"
fi
docker compose -f infra/kind/registry/compose.yml down -v --remove-orphans
rm -rf "$STAAT"
echo "Cluster, registry en $STAAT weg."
