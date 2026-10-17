#!/bin/bash
# Bouwt de images van API, BFF en werkplek, maakt per image een SBOM (CycloneDX) en scant die
# met Trivy op kwetsbaarheden (hoog en kritiek) (ADR-0022). Trivy is hetzelfde gepinde image
# als in scripts/ci/kwetsbaarheden.sh. Vereist Docker.
#
# Omgeving (allemaal optioneel):
#   IMAGE_PREFIX  naam vóór /api, /bff en /werkplek (standaard: uitvoeringsplatform)
#   IMAGE_TAG     tag van de images (standaard: lokaal)
#   SBOM_MAP      map voor de SBOM's (standaard: een tijdelijke map, na afloop weg)
set -euo pipefail
cd "$(dirname "$0")/../.."

prefix="${IMAGE_PREFIX:-uitvoeringsplatform}"
tag="${IMAGE_TAG:-lokaal}"
werk="$(mktemp -d)"
sboms="${SBOM_MAP:-$werk/sbom}"
mkdir -p "$sboms" "$werk/cache"

trivy() { docker compose -f scripts/ci/trivy/compose.yml "$@"; }
opruimen() {
  trivy down --remove-orphans >/dev/null 2>&1 || true
  # Trivy draait als root; in CI (Linux) zijn de cachebestanden dan van root.
  trivy run --rm --entrypoint rm -v "$werk:/werk" trivy -rf /werk/cache /werk/images >/dev/null 2>&1 || true
  rm -rf "$werk"
}
trap opruimen EXIT

mkdir -p "$werk/images"
for app in api bff werkplek; do
  image="$prefix/$app:$tag"
  echo "== $image bouwen"
  docker build --quiet -f infra/images/Dockerfile --target "$app" -t "$image" .
  # Via een tar-bestand, zodat Trivy de Docker-socket niet nodig heeft.
  docker save -o "$werk/images/$app.tar" "$image"

  echo "== $image: SBOM en scan"
  trivy run --rm --quiet-pull -v "$werk/images:/images:ro" -v "$werk/cache:/root/.cache/trivy" \
    -v "$sboms:/sbom" trivy \
    image --input "/images/$app.tar" --format cyclonedx --output "/sbom/$app.cdx.json"
  trivy run --rm --quiet-pull -v "$werk/cache:/root/.cache/trivy" -v "$sboms:/sbom:ro" trivy \
    sbom --severity HIGH,CRITICAL --exit-code 1 "/sbom/$app.cdx.json"
done

echo; echo "Images gebouwd en gescand."
if [ -n "${SBOM_MAP:-}" ]; then echo "SBOM's in $SBOM_MAP."; fi
