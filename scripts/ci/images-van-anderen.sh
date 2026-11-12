#!/bin/bash
# Scant de images van anderen die het platform draait: wat in infra/k8s/base/basis/ staat (postgres,
# Keycloak, SeaweedFS, Mailpit), op tag plus digest (ADR-0022, aanvulling 2026-11-12). Per image een
# SBOM (CycloneDX) en een scan op HIGH en CRITICAL, met de uitzonderingen uit
# scripts/ci/trivy/uitzonderingen-images.yaml. Fulcio, TSA, socat, de registry en de policy-controller
# niet: dat is gereedschap voor het lokale cluster. Trivy haalt elk image zelf uit de registry
# (zonder Docker-socket), voor linux/amd64 zoals de runner en kind. Trivy is hetzelfde gepinde image
# als in scripts/ci/images.sh. Vereist Docker en node.
#
# Omgeving (allemaal optioneel):
#   RAPPORT        bestand voor een rapport in Markdown. Dan faalt het script niet op een bevinding
#                  (de dagelijkse run op main, die er een issue van maakt). Zonder RAPPORT faalt het
#                  op HIGH of CRITICAL met een fix (een pull request); zonder fix noemt het ze
#                  alleen. Een scan die niet lukt, faalt altijd.
#   GITHUB_OUTPUT  met RAPPORT: het aantal bevindingen en het rapport als uitvoer van de stap
#   SBOM_MAP       map voor de SBOM's (standaard: een tijdelijke map, na afloop weg)
set -euo pipefail
cd "$(dirname "$0")/../.."

node scripts/ci/controleer-uitzonderingen-images.mjs
lijst=$(node scripts/ci/images-van-anderen.mjs lijst)
mapfile -t regels <<<"$lijst"

werk="$(mktemp -d)"
sboms="${SBOM_MAP:-$werk/sbom}"
uitslag="$werk/uitslag"
mkdir -p "$sboms" "$werk/cache" "$uitslag"

trivy() { docker compose -f scripts/ci/trivy/compose.yml "$@"; }
# Trivy als de eigen gebruiker: anders zijn cache en SBOM's op Linux van root en kan niemand ze
# zonder sudo weggooien.
trivy_run() {
  trivy run --rm --quiet-pull --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$werk/cache:/cache" "$@"
}
opruimen() {
  trivy down --remove-orphans >/dev/null 2>&1 || true
  rm -rf "$werk"
}
trap opruimen EXIT

for regel in "${regels[@]}"; do
  naam="${regel%%$'\t'*}"
  image="${regel#*$'\t'}"
  echo "== $image: SBOM"
  trivy_run -v "$sboms:/sbom" trivy \
    image --cache-dir /cache --image-src remote --platform linux/amd64 \
    --format cyclonedx --output "/sbom/$naam.cdx.json" "$image"
  echo "== $image: scan"
  trivy_run -v "$sboms:/sbom:ro" -v "$uitslag:/uitslag" trivy \
    sbom --cache-dir /cache --severity HIGH,CRITICAL \
    --ignorefile /src/scripts/ci/trivy/uitzonderingen-images.yaml \
    --format json --output "/uitslag/$naam.json" "/sbom/$naam.cdx.json"
done

echo
if [ -n "${RAPPORT:-}" ]; then
  node scripts/ci/images-van-anderen.mjs rapport "$uitslag" --uitvoer "$RAPPORT" \
    ${GITHUB_OUTPUT:+--github-output "$GITHUB_OUTPUT"}
  echo "Rapport in $RAPPORT."
else
  node scripts/ci/images-van-anderen.mjs rapport "$uitslag"
  echo "Images van anderen gescand: geen HIGH of CRITICAL met een fix."
fi
if [ -n "${SBOM_MAP:-}" ]; then echo "SBOM's in $SBOM_MAP."; fi
