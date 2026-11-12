#!/bin/bash
# SAST met Semgrep CE (ADR-0017). Het image staat gepind in scripts/ci/semgrep/compose.yml.
# Faalt bij een bevinding met ernst ERROR, HIGH of CRITICAL, of als een regelset niet laadt;
# de rest (WARNING, MEDIUM, INFO, LOW) komt alleen in het log. Semgrep gebruikt beide
# schalen door elkaar, afhankelijk van de regel. Vereist Docker, netwerk naar semgrep.dev en jq.
set -euo pipefail
cd "$(dirname "$0")/../.."

semgrep() { docker compose -f scripts/ci/semgrep/compose.yml "$@"; }
trap 'semgrep down --remove-orphans >/dev/null 2>&1' EXIT

# Regelsets uit de Semgrep Registry (intern gebruik, zie de licentie in ADR-0017) plus de
# eigen regels uit de repository.
REGELS=(
  --config p/default
  --config p/typescript
  --config p/javascript
  --config p/nodejs
  --config p/react
  --config p/jwt
  --config scripts/ci/semgrep/regels
)

uitvoer=$(semgrep run --rm --quiet-pull semgrep \
  semgrep scan "${REGELS[@]}" --metrics off --json --quiet) || true

# De here-string vóór de andere redirects: Semgrep 1.183.0 leest `<<<` na een redirect niet.
if ! jq -e . <<<"$uitvoer" >/dev/null 2>&1; then
  echo "Semgrep gaf geen geldige uitvoer:"; echo "$uitvoer"; exit 1
fi

fouten=$(jq '.errors | length' <<<"$uitvoer")
if [ "$fouten" -gt 0 ]; then
  echo "Semgrep meldt $fouten fout(en) bij het laden of scannen:"
  jq -r '.errors[] | "- \(.type // "fout"): \(.message // .)"' <<<"$uitvoer"
  exit 1
fi

BLOKKEREND='["ERROR", "HIGH", "CRITICAL"]'
blokkerend() { jq --argjson b "$BLOKKEREND" '[.results[] | select(.extra.severity as $s | $b | index($s))] | length' <<<"$uitvoer"; }

jq -r '.results[] | "\(.extra.severity)\t\(.path):\(.start.line)\t\(.check_id)\n\t\(.extra.message)"' <<<"$uitvoer"
echo "Gescand: $(jq '.paths.scanned | length' <<<"$uitvoer") bestanden."
aantal=$(blokkerend)
echo "Bevindingen: $aantal blokkerend, $(( $(jq '.results | length' <<<"$uitvoer") - aantal )) overig."
[ "$aantal" -eq 0 ]
