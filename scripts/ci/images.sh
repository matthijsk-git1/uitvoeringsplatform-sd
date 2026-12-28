#!/bin/bash
# Bouwt de images van API, BFF, werkplek en portaal, maakt per image een SBOM (CycloneDX) en scant die
# met Trivy op kwetsbaarheden (hoog en kritiek) (ADR-0022). Daarna de Node-versie in API en BFF tegen de
# beveiligingsreleases van Node (controleer-node-versie.mjs), want die ziet Trivy niet. Trivy is hetzelfde gepinde image
# als in scripts/ci/kwetsbaarheden.sh. Vereist Docker.
# Uitzonderingen uit scripts/ci/trivy/uitzonderingen-images.yaml, dezelfde lijst als voor de images van anderen
# (ADR-0022, aanvulling 2026-11-23): elk met reden en einddatum. Na de einddatum telt Trivy de bevinding weer mee;
# reden en einddatum zelf toetst pnpm controle (controleer-uitzonderingen-images.mjs).
#
# Omgeving (allemaal optioneel):
#   IMAGE_PREFIX  naam vóór /api, /bff, /werkplek en /portaal (standaard: uitvoeringsplatform)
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

# De XSD's van iWmo gaan mee in het image van de API; ze staan niet in de repository (ADR-0039).
bash scripts/ci/iwmo-xsd.sh
bash scripts/ci/ijw-xsd.sh

# De commit van dit image, met `-gewijzigd` als er in de werkmap iets anders staat: de API legt hem vast bij elk besluit (ADR-0037, aanvulling
# 2026-12-25).
versie="$(git describe --always --dirty=-gewijzigd --abbrev=40 --exclude '*')"

mkdir -p "$werk/images"
for app in api bff werkplek portaal; do
  image="$prefix/$app:$tag"
  echo "== $image bouwen"
  docker build --quiet -f infra/images/Dockerfile --target "$app" --build-arg "PROGRAMMAVERSIE=$versie" -t "$image" .
  # Via een tar-bestand, zodat Trivy de Docker-socket niet nodig heeft.
  docker save -o "$werk/images/$app.tar" "$image"

  echo "== $image: SBOM en scan"
  trivy_run -v "$werk/images:/images:ro" -v "$sboms:/sbom" trivy \
    image --cache-dir /cache --input "/images/$app.tar" --format cyclonedx --output "/sbom/$app.cdx.json"
  trivy_run -v "$sboms:/sbom:ro" trivy \
    sbom --cache-dir /cache --severity HIGH,CRITICAL --exit-code 1 \
    --ignorefile /src/scripts/ci/trivy/uitzonderingen-images.yaml "/sbom/$app.cdx.json"
done

# Trivy ziet de Node-runtime in distroless niet (ADR-0022, aanvulling 2026-12-05): de versie in het image naast
# de beveiligingsreleases van Node.
echo "== Node in de distroless-images"
versies=()
for app in api bff; do
  versies+=("$app=$(docker run --rm --entrypoint /nodejs/bin/node "$prefix/$app:$tag" --version)")
done
node scripts/ci/controleer-node-versie.mjs "${versies[@]}"

echo "== De programmaversie in het image van de API"
gevonden="$(docker run --rm --entrypoint /nodejs/bin/node "$prefix/api:$tag" --print process.env.PROGRAMMAVERSIE)"
if [ "$gevonden" != "$versie" ]; then
  echo "FOUT: het image van de API zegt versie ${gevonden:-niets}, verwacht $versie" >&2
  exit 1
fi

echo; echo "Images gebouwd en gescand."
if [ -n "${SBOM_MAP:-}" ]; then echo "SBOM's in $SBOM_MAP."; fi
