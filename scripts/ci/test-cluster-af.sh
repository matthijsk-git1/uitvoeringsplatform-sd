#!/bin/bash
# Test dat het weggooien en het opnieuw opbouwen van het lokale cluster geen back-ups wissen (AUD-008). back-up.sh zet een
# back-up standaard in $STAAT/back-ups, en af.sh en op.sh maken $STAAT leeg. Draait af.sh met een nagebootste kind en
# docker, in een tijdelijke map; geen cluster. Vereist alleen bash.
set -euo pipefail
cd "$(dirname "$0")/../.."

tmp="${TMPDIR:-/tmp}"
map=$(mktemp -d "${tmp%/}/cluster-af.XXXXXX")
trap 'rm -rf "$map"' EXIT
fouten=0
toets() { # omschrijving, commando...
  local omschrijving="$1"
  shift
  if "$@"; then echo "ok: $omschrijving"; else echo "FOUT: $omschrijving"; fouten=$((fouten + 1)); fi
}
weg() { [ ! -e "$1" ] && [ ! -L "$1" ]; }

mkdir "$map/bin"
printf '#!/bin/sh\nexit 0\n' >"$map/bin/kind"
cp "$map/bin/kind" "$map/bin/docker"
chmod 755 "$map/bin/kind" "$map/bin/docker"

opzet() { # map: zoals op.sh hem achterlaat
  mkdir -p "$1/tls" "$1/sigstore"
  chmod 700 "$1"
  echo sleutel >"$1/tls/ca.key"
  echo geheim >"$1/sigstore/bouw.secret"
  echo stil >"$1/.verborgen"
}
af() { PATH="$map/bin:$PATH" STAAT="$1" bash scripts/cluster/af.sh >"$map/uitvoer" 2>&1; }

echo "== Zonder back-ups"
opzet "$map/zonder"
toets "af.sh slaagt" af "$map/zonder"
toets "de hele map is weg" weg "$map/zonder"
toets "af.sh nog een keer, zonder map" af "$map/zonder"

echo "== Met een lege map voor back-ups"
opzet "$map/leeg"
mkdir -m 700 "$map/leeg/back-ups"
toets "af.sh slaagt" af "$map/leeg"
toets "de hele map is weg" weg "$map/leeg"

echo "== Met een back-up"
opzet "$map/met"
mkdir -m 700 "$map/met/back-ups"
echo dump >"$map/met/back-ups/vlietdorp-20261224-120000.dump"
toets "af.sh slaagt" af "$map/met"
toets "de back-up staat er nog" grep -qx dump "$map/met/back-ups/vlietdorp-20261224-120000.dump"
toets "alleen de back-ups zijn over, geen sleutel" [ "$(ls -A "$map/met")" = back-ups ]
toets "de uitvoer noemt de map met back-ups" grep -qF "$map/met/back-ups" "$map/uitvoer"

echo "== De map met back-ups is een symlink"
opzet "$map/link"
mkdir -m 700 "$map/elders"
echo dump >"$map/elders/eigen.dump"
ln -s "$map/elders" "$map/link/back-ups"
toets "af.sh slaagt" af "$map/link"
toets "de back-up achter de link staat er nog" grep -qx dump "$map/elders/eigen.dump"
toets "geen sleutel over" weg "$map/link/tls"

echo "== Elk script gaat langs wis_staat"
# op.sh vraagt een echt cluster; daarom hier alleen dat geen script de hele map zelf wist.
toets "geen script wist \$STAAT zelf" [ -z "$(grep -nE 'rm -rf? .*"\$STAAT/?"' scripts/cluster/*.sh | grep -v '^scripts/cluster/gedeeld.sh:')" ]
toets "op.sh maakt de map leeg met wis_staat" grep -qx wis_staat scripts/cluster/op.sh

[ "$fouten" = 0 ] || exit 1
