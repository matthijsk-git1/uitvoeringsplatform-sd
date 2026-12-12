#!/bin/bash
# De XSD's van iWmo 3.2 (B-056) staan niet in de repository (ADR-0039, optie 2A). Dit script haalt de zip op bij
# istandaarden.nl, toetst de sha256 en pakt de drie bestanden die het platform gebruikt uit in apps/api/iwmo-xsd/
# (in .gitignore). De unittests van de adapter iwmo, de build van het image van de API en de API zelf lezen ze daar.
#
#   bash scripts/ci/iwmo-xsd.sh
#
# De link op de releasepagina bevat een sleutel die kan veranderen; het script leest de pagina daarom elke keer en
# neemt de link die bij het onderdeel "XSD's" staat. Past die niet op de checksum, dan probeert het de andere
# downloads van de pagina; de checksum beslist. Ligt de zip er al met de juiste checksum (ook uit de cache van CI),
# dan haalt het niets op.
#
# Leest: IWMO_XSD_MAP (waar de XSD's komen), IWMO_XSD_PAGINA, IWMO_XSD_BASIS en IWMO_XSD_SHA256 (alleen voor
# de test, scripts/ci/test-iwmo-xsd.sh). Vereist curl en unzip.
set -euo pipefail
cd "$(dirname "$0")/../.."

SHA256="${IWMO_XSD_SHA256:-06f7939baa097d88e816589be92c7fe28496f6da0a83addac4d4283c66057b4b}"
PAGINA="${IWMO_XSD_PAGINA:-https://www.istandaarden.nl/domain/iwmo/specificaties/release-3-2-0}"
BASIS="${IWMO_XSD_BASIS:-https://www.istandaarden.nl}"
MAP="${IWMO_XSD_MAP:-apps/api/iwmo-xsd}"
ZIP="$MAP/iwmo-3.2-xsd.zip"
BESTANDEN="Basisschema.xsd WMO301.xsd WMO302.xsd"
# Ruim boven de 37 kB van de zip; een download die groter is, is iets anders.
MAX_BYTES=5000000

fout() {
  echo "FOUT: $*" >&2
  exit 1
}

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

klopt() { # bestand
  [ -f "$1" ] && [ "$(sha256 "$1")" = "$SHA256" ]
}

haal() { # url, doel
  curl --silent --show-error --fail --location --max-time 60 --retry 2 --max-filesize "$MAX_BYTES" -o "$2" "$1"
}

command -v curl >/dev/null 2>&1 || fout "curl ontbreekt"
command -v unzip >/dev/null 2>&1 || fout "unzip ontbreekt"
mkdir -p "$MAP"

if klopt "$ZIP"; then
  echo "ok: de zip met de XSD's van iWmo 3.2 ligt er al, met de juiste checksum"
else
  werk=$(mktemp -d)
  trap 'rm -rf "$werk"' EXIT
  haal "$PAGINA" "$werk/pagina.html" && [ -s "$werk/pagina.html" ] ||
    fout "de releasepagina van iWmo 3.2 is niet op te halen ($PAGINA)"

  # Alle downloads van de pagina, met vooraan de link die direct boven de kop "XSD's" staat.
  links=$(awk '
    { regel = $0
      while (match(regel, /href="\/services\/file\/get\?key=[A-Za-z0-9_-]+"/)) {
        link = substr(regel, RSTART + 6, RLENGTH - 7)
        alle[++n] = link
        laatste = link
        regel = substr(regel, RSTART + RLENGTH)
      }
    }
    /<h4[^>]*>XSD(&#039;|.)s<\/h4>/ && !eerste { eerste = laatste }
    END {
      if (eerste) print eerste
      for (i = 1; i <= n; i++) if (alle[i] != eerste) print alle[i]
    }' "$werk/pagina.html")
  [ -n "$links" ] || fout "de releasepagina noemt geen download meer ($PAGINA); kijk of de pagina is veranderd"

  gevonden=""
  for link in $links; do
    if haal "$BASIS$link" "$werk/kandidaat.zip" 2>/dev/null && klopt "$werk/kandidaat.zip"; then
      gevonden=ja
      break
    fi
  done
  [ -n "$gevonden" ] || fout "geen download op de releasepagina heeft sha256 $SHA256:" \
    "de zip met de XSD's is veranderd of weg. Kijk op $PAGINA en leg een nieuwe checksum vast in B-056 en in dit script"
  mv "$werk/kandidaat.zip" "$ZIP"
  echo "ok: de zip met de XSD's van iWmo 3.2 opgehaald, checksum klopt"
fi

# shellcheck disable=SC2086  # de bestandsnamen zijn losse woorden
unzip -q -o -j "$ZIP" $BESTANDEN -d "$MAP" || fout "de zip mist een van: $BESTANDEN"
echo "ok: $BESTANDEN in $MAP"
