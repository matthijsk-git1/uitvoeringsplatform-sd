#!/bin/bash
# Test scripts/ci/iwmo-xsd.sh (ADR-0039) op een nagebootste site op 127.0.0.1, zonder internet. Vooral wat
# geweigerd moet worden (LES-0007): een zip met een andere checksum, een pagina zonder download, een zip zonder de
# XSD's. Na een weigering ligt er geen zip en geen XSD. Vereist bash, curl, unzip, node en python3 (voor de proefzip).
set -euo pipefail
cd "$(dirname "$0")/../.."

tmp="${TMPDIR:-/tmp}"
werk=$(mktemp -d "${tmp%/}/iwmo-xsd.XXXXXX")
server=
opruimen() {
  [ -z "$server" ] || kill "$server" 2>/dev/null || true
  rm -rf "$werk"
}
trap opruimen EXIT
fouten=0

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi
}
maak_zip() { # doel, bestanden...
  local doel="$1"
  shift
  (cd "$werk/bron" && python3 -m zipfile -c "$doel" "$@")
}

# De nagebootste site: /services/file/get?key=<naam> geeft het bestand downloads/<naam>, /<naam>.html een pagina.
site="$werk/site"
mkdir -p "$werk/bron" "$site/downloads"
for b in Basisschema.xsd WMO301.xsd WMO302.xsd WMO305.xsd; do echo "<proef naam=\"$b\"/>" >"$werk/bron/$b"; done
maak_zip "$site/downloads/goed" Basisschema.xsd WMO301.xsd WMO302.xsd WMO305.xsd
maak_zip "$site/downloads/onvolledig" Basisschema.xsd WMO305.xsd
echo "iets anders" >"$site/downloads/anders"
goed=$(sha256 "$site/downloads/goed")
onvolledig=$(sha256 "$site/downloads/onvolledig")

pagina() { # naam, sleutel boven de kop XSD's, sleutel eronder
  cat >"$site/$1.html" <<HTML
<a href="/services/totaalpakket/specificaties/release-3-2-0/nl" class="file-download" download>
<a href="/services/file/get?key=$2" class="file-download">
  <h4 class="title">XSD&#039;s</h4>
<a href="/services/file/get?key=$3" class="file-download">
  <h4 class="title">XSLT&#039;s</h4>
HTML
}
pagina gewoon goed anders
pagina verschoven anders goed
pagina weg anders anders
pagina gewoon-onvolledig onvolledig anders
echo "<p>Geen downloads meer</p>" >"$site/leeg.html"

node -e '
  const { createServer } = require("node:http");
  const { readFile } = require("node:fs");
  const { join } = require("node:path");
  const site = process.argv[1];
  createServer((vraag, antwoord) => {
    const url = new URL(vraag.url, "http://127.0.0.1");
    const naam = url.pathname === "/services/file/get" ? url.searchParams.get("key") : url.pathname.slice(1);
    const pad = /^[a-z-]+(\.html)?$/.test(naam ?? "")
      ? join(site, url.pathname === "/services/file/get" ? "downloads" : "", naam)
      : null;
    if (!pad) return antwoord.writeHead(404).end();
    readFile(pad, (fout, inhoud) => (fout ? antwoord.writeHead(404).end() : antwoord.writeHead(200).end(inhoud)));
  }).listen(0, "127.0.0.1", function () {
    require("node:fs").writeFileSync(join(site, "poort"), String(this.address().port));
  });
' "$site" &
server=$!
for _ in $(seq 1 50); do [ -s "$site/poort" ] && break; sleep 0.1; done
[ -s "$site/poort" ] || { echo "FOUT: de nagebootste site start niet"; exit 1; }
adres="http://127.0.0.1:$(cat "$site/poort")"

geval() { # omschrijving, verwacht (slaagt|faalt), pagina, sha256, [tekst in de uitvoer]
  local map="$werk/uit-$RANDOM" uitkomst=faalt uitvoer
  if uitvoer=$(IWMO_XSD_MAP="$map" IWMO_XSD_PAGINA="$adres/$3.html" IWMO_XSD_BASIS="$adres" \
    IWMO_XSD_SHA256="$4" bash scripts/ci/iwmo-xsd.sh 2>&1); then
    uitkomst=slaagt
  fi
  if [ "$uitkomst" != "$2" ]; then
    echo "FOUT: $1: $uitkomst, verwacht $2"; echo "$uitvoer" | sed 's/^/    /'; fouten=$((fouten + 1)); return
  fi
  if [ -n "${5:-}" ] && ! echo "$uitvoer" | grep -q -- "$5"; then
    echo "FOUT: $1: de uitvoer noemt niet '$5'"; echo "$uitvoer" | sed 's/^/    /'; fouten=$((fouten + 1)); return
  fi
  if [ "$2" = slaagt ]; then
    for b in Basisschema.xsd WMO301.xsd WMO302.xsd; do
      [ -f "$map/$b" ] || { echo "FOUT: $1: $b ontbreekt"; fouten=$((fouten + 1)); return; }
    done
    [ ! -e "$map/WMO305.xsd" ] || { echo "FOUT: $1: pakt meer uit dan de drie XSD's"; fouten=$((fouten + 1)); return; }
  elif [ "$4" != "$onvolledig" ] && [ -n "$(ls -A "$map" 2>/dev/null)" ]; then
    echo "FOUT: $1: na de weigering ligt er iets in de map: $(ls -A "$map")"; fouten=$((fouten + 1)); return
  elif ls "$map"/*.xsd >/dev/null 2>&1 && [ "$4" != "$onvolledig" ]; then
    echo "FOUT: $1: na de weigering ligt er een XSD"; fouten=$((fouten + 1)); return
  fi
  echo "ok: $1: $uitkomst"
}

geval "de link boven de kop XSD's, checksum klopt" slaagt gewoon "$goed" "opgehaald"
geval "de link staat ergens anders op de pagina: de checksum beslist" slaagt verschoven "$goed" "opgehaald"
geval "geen download met de checksum" faalt weg "$goed" "is veranderd of weg"
geval "de zip is veranderd (andere checksum verwacht)" faalt gewoon "0000000000000000000000000000000000000000000000000000000000000000" "is veranderd of weg"
geval "een pagina zonder downloads" faalt leeg "$goed" "noemt geen download meer"
geval "een pagina die er niet is" faalt bestaat-niet "$goed" "niet op te halen"
geval "een zip met de checksum maar zonder de XSD's" faalt gewoon-onvolledig "$onvolledig" ""

# Een zip die er al ligt met de juiste checksum: niets ophalen (de pagina bestaat niet eens).
map="$werk/cache"
mkdir -p "$map"
cp "$site/downloads/goed" "$map/iwmo-3.2-xsd.zip"
if uitvoer=$(IWMO_XSD_MAP="$map" IWMO_XSD_PAGINA="$adres/bestaat-niet.html" IWMO_XSD_BASIS="$adres" \
  IWMO_XSD_SHA256="$goed" bash scripts/ci/iwmo-xsd.sh 2>&1) && [ -f "$map/WMO301.xsd" ]; then
  echo "ok: een zip uit de cache met de juiste checksum: niets opgehaald"
else
  echo "FOUT: een zip uit de cache met de juiste checksum is niet gebruikt"; echo "$uitvoer" | sed 's/^/    /'; fouten=$((fouten + 1))
fi
# Een zip die er ligt met een andere checksum wordt vervangen.
echo "oud" >"$map/iwmo-3.2-xsd.zip"
if IWMO_XSD_MAP="$map" IWMO_XSD_PAGINA="$adres/gewoon.html" IWMO_XSD_BASIS="$adres" \
  IWMO_XSD_SHA256="$goed" bash scripts/ci/iwmo-xsd.sh >/dev/null 2>&1 && [ "$(sha256 "$map/iwmo-3.2-xsd.zip")" = "$goed" ]; then
  echo "ok: een zip in de cache met een andere checksum is vervangen"
else
  echo "FOUT: een zip in de cache met een andere checksum is niet vervangen"; fouten=$((fouten + 1))
fi

if [ "$fouten" -gt 0 ]; then echo "FOUT: $fouten geval(len)"; exit 1; fi
echo "ok: iwmo-xsd.sh haalt alleen de zip met de juiste checksum op"
