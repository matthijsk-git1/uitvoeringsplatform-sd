#!/bin/bash
# De XSD's van iJw 3.2.0 (B-062) staan niet in de repository (ADR-0044, optie 3A). Dit script haalt de vijf bestanden die
# het platform gebruikt op uit de openbare repository van het Zorginstituut, op een vaste tag, toetst per bestand de sha256 en
# zet ze in apps/api/ijw-xsd/ (in .gitignore). De unittests van de adapter ijw, de build van het image van de API en de
# API zelf lezen ze daar.
#
#   bash scripts/ci/ijw-xsd.sh
#
# Ligt een bestand er al met de juiste checksum (ook uit de cache van CI), dan haalt het dat niet op. Past één bestand
# niet, dan verandert er niets in de map.
#
# Leest: IJW_XSD_MAP (waar de XSD's komen), IJW_XSD_BASIS en IJW_XSD_SHA256 (vijf checksums in de volgorde hieronder;
# alleen voor de test, scripts/ci/test-ijw-xsd.sh). Vereist curl.
set -euo pipefail
cd "$(dirname "$0")/../.."

BESTANDEN=(basisschema.xsd JW301.xsd JW302.xsd JW315.xsd JW316.xsd)
STANDAARD_SHA256="f5be0f4fc68d30549fabf090cf5940aaeb3a02b8053c6ed99404cf7144a408db
122a1e3831d1368ac9567a5ade65a809fbad6521b89462efe1eaaba66aa75d49
ce8c041dc12bccd7f9b8d2a25997586bc2bab9f37eecd280f01883fea0ca1f4c
f0ed0de869d27f57ec8e5a082e26d050a7e9691bdd345d318ddfd64a03bfd91b
295707e78d19124ab080feaae0c44c1ef40403efdc0cb931c71f529975618dac"
BASIS="${IJW_XSD_BASIS:-https://repository.istandaarden.nl/istandaarden/ijw/xsd/-/raw/3.2.0/xsd}"
MAP="${IJW_XSD_MAP:-apps/api/ijw-xsd}"
# Ruim boven de 112 kB van het basisschema; een download die groter is, is iets anders.
MAX_BYTES=5000000

fout() {
  echo "FOUT: $*" >&2
  exit 1
}

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

klopt() { # bestand, sha256
  [ -f "$1" ] && [ "$(sha256 "$1")" = "$2" ]
}

command -v curl >/dev/null 2>&1 || fout "curl ontbreekt"
# shellcheck disable=SC2206  # losse woorden
SHA256=(${IJW_XSD_SHA256:-$STANDAARD_SHA256})
[ "${#SHA256[@]}" -eq "${#BESTANDEN[@]}" ] || fout "IJW_XSD_SHA256 heeft geen ${#BESTANDEN[@]} checksums"
mkdir -p "$MAP"

werk=$(mktemp -d)
trap 'rm -rf "$werk"' EXIT
opgehaald=0
for i in "${!BESTANDEN[@]}"; do
  b="${BESTANDEN[$i]}"
  klopt "$MAP/$b" "${SHA256[$i]}" && continue
  curl --silent --show-error --fail --location --max-time 60 --retry 2 --max-filesize "$MAX_BYTES" \
    -o "$werk/$b" "$BASIS/$b" || fout "$b is niet op te halen ($BASIS)"
  klopt "$werk/$b" "${SHA256[$i]}" || fout "$b heeft een andere sha256 dan ${SHA256[$i]}: het bestand op tag 3.2.0 is" \
    "veranderd. Kijk op $BASIS en leg een nieuwe checksum vast in B-062, in dit script en in de adapter ijw"
  opgehaald=$((opgehaald + 1))
done
for b in "${BESTANDEN[@]}"; do [ ! -f "$werk/$b" ] || mv "$werk/$b" "$MAP/$b"; done
if [ "$opgehaald" -eq 0 ]; then
  echo "ok: de XSD's van iJw 3.2 liggen er al, met de juiste checksum"
else
  echo "ok: $opgehaald van de ${#BESTANDEN[@]} XSD's van iJw 3.2 opgehaald in $MAP, checksum klopt"
fi
