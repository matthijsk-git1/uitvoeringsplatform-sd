#!/bin/bash
# De job cluster (ADR-0021): het lokale cluster van niets opbouwen met pnpm cluster:op (met de
# rooktest), de afscherming controleren (TLS naar postgres, NetworkPolicies, Pod Security,
# cosign), de specificaties via de browser en axe tegen het cluster, de inloglimiet achter nginx
# (dreigingsmodel D1), herstel van één gemeente
# oefenen en alles weer weggooien. Een groene build bewijst zo ook dat het cluster opkomt
# (LES-0003). Vereist wat scripts/cluster/op.sh en scripts/cluster/specificaties.sh vereisen.
set -euo pipefail
cd "$(dirname "$0")/../.."

opruimen() {
  status=$?
  if [ "$status" -ne 0 ] && kind get clusters 2>/dev/null | grep -qx uitvoeringsplatform; then
    echo; echo "== Toestand bij de fout"
    kubectl --context kind-uitvoeringsplatform get pods -A || true
    kubectl --context kind-uitvoeringsplatform -n flux-system get ocirepository,kustomization || true
    docker logs --tail 20 uitvoeringsplatform-fulcio 2>&1 || true
    docker logs --tail 20 uitvoeringsplatform-tsa 2>&1 || true
    kubectl --context kind-uitvoeringsplatform -n uitvoeringsplatform get events --sort-by=.lastTimestamp | tail -30 || true
  fi
  bash scripts/cluster/af.sh >/dev/null 2>&1 || true
  exit "$status"
}
trap opruimen EXIT

bash scripts/cluster/op.sh
echo
bash scripts/cluster/controleer-afscherming.sh
echo
bash scripts/cluster/specificaties.sh
echo
# Na de specificaties: deze controle gebruikt de inloglimiet van die minuut op.
bash scripts/cluster/controleer-inloglimiet.sh
echo
bash scripts/cluster/oefen-herstel.sh vlietdorp
