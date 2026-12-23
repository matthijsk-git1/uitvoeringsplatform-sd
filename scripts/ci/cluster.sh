#!/bin/bash
# De job cluster (ADR-0021): het lokale cluster van niets opbouwen met pnpm cluster:op (met de
# rooktest), de afscherming controleren (TLS naar postgres, NetworkPolicies, Pod Security,
# cosign), de specificaties via de browser en axe tegen het cluster, de inloglimiet achter nginx
# (dreigingsmodel D1), herstel van één gemeente
# oefenen, de uitval van één gemeente oefenen (ADR-0014) en alles weer weggooien. Een groene build bewijst zo ook dat het cluster opkomt
# (LES-0003). Vereist wat scripts/cluster/op.sh en scripts/cluster/specificaties.sh vereisen.
set -euo pipefail
cd "$(dirname "$0")/../.."

opruimen() {
  status=$?
  if [ "$status" -ne 0 ] && kind get clusters 2>/dev/null | grep -qx uitvoeringsplatform; then
    echo; echo "== Toestand bij de fout"
    kubectl --context kind-uitvoeringsplatform get pods -A || true
    kubectl --context kind-uitvoeringsplatform -n flux-system get ocirepository,kustomization || true
    # Fulcio zet de reden van een weigering boven een lange stacktrace: daarom meer dan 20 regels.
    docker logs --tail 150 uitvoeringsplatform-fulcio 2>&1 || true
    docker logs --tail 20 uitvoeringsplatform-keycloak-door 2>&1 || true
    docker logs --tail 20 uitvoeringsplatform-tsa 2>&1 || true
    kubectl --context kind-uitvoeringsplatform -n uitvoeringsplatform get events --sort-by=.lastTimestamp | tail -30 || true
    # Herstarte containers: waarom ze stopten (bijvoorbeeld OOMKilled) en de laatste regels van de vorige
    # log. Alleen eigen pods met synthetische gegevens; de apps loggen geen persoonsgegevens.
    kubectl --context kind-uitvoeringsplatform -n uitvoeringsplatform get pods -o json 2>/dev/null |
      jq -r '.items[] | .metadata.name as $pod | .status.containerStatuses[]? | select(.restartCount > 0)
        | "\($pod) \(.name) \(.restartCount) \(.lastState.terminated.reason // "-") \(.lastState.terminated.exitCode // "-")"' |
      while read -r pod container keer reden code; do
        echo; echo "== $pod/$container: $keer keer herstart, laatst $reden (exitcode $code)"
        kubectl --context kind-uitvoeringsplatform -n uitvoeringsplatform logs "$pod" -c "$container" --previous --tail 40 || true
      done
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
# Met een half miljoen auditregels: past het herstel in de echte herstelpod (AUD-006)?
OEFEN_AUDITREGELS=500000 bash scripts/cluster/oefen-herstel.sh vlietdorp
echo
# Eén gemeente valt uit, langs nginx, BFF en Service (AUD-007). Als laatste: hij sluit databases af.
bash scripts/cluster/oefen-uitval.sh
