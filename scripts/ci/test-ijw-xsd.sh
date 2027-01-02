#!/bin/bash
# Test scripts/ci/ijw-xsd.sh (ADR-0044) op een nagebootste site op 127.0.0.1, zonder internet. Vooral wat geweigerd moet
# worden (LES-0007): een bestand met een andere checksum of een bestand dat er niet is. Na een weigering is de map niet
# veranderd. Vereist bash, curl en node.
set -euo pipefail
cd "$(dirname "$0")/../.."

tmp="${TMPDIR:-/tmp}"
werk=$(mktemp -d "${tmp%/}/ijw-xsd.XXXXXX")
server=
opruimen() {
  [ -z "$server" ] || kill "$server" 2>/dev/null || true
  rm -rf "$werk"
}
trap opruimen EXIT
fouten=0
bestanden=(basisschema.xsd JW301.xsd JW302.xsd JW315.xsd JW316.xsd)

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi
}

# De nagebootste site: `goed` met alle bestanden, `anders` met een veranderd JW302, `onvolledig` zonder JW302.
site="$werk/site"
mkdir -p "$site/goed" "$site/anders" "$site/onvolledig"
for b in "${bestanden[@]}"; do
  for variant in goed anders onvolledig; do echo "<proef naam=\"$b\"/>" >"$site/$variant/$b"; done
done
echo "iets anders" >"$site/anders/JW302.xsd"
rm "$site/onvolledig/JW302.xsd"
goed=$(for b in "${bestanden[@]}"; do sha256 "$site/goed/$b"; done)

node -e '
  const { createServer } = require("node:http");
  const { readFile, writeFileSync } = require("node:fs");
  const { join } = require("node:path");
  const site = process.argv[1];
  createServer((vraag, antwoord) => {
    if (!/^\/[a-z]+\/[A-Za-z0-9]+\.xsd$/.test(vraag.url)) return antwoord.writeHead(404).end();
    readFile(join(site, vraag.url), (fout, inhoud) =>
      fout ? antwoord.writeHead(404).end() : antwoord.writeHead(200).end(inhoud));
  }).listen(0, "127.0.0.1", function () {
    writeFileSync(join(site, "poort"), String(this.address().port));
  });
' "$site" &
server=$!
for _ in $(seq 1 50); do [ -s "$site/poort" ] && break; sleep 0.1; done
[ -s "$site/poort" ] || { echo "FOUT: de nagebootste site start niet"; exit 1; }
adres="http://127.0.0.1:$(cat "$site/poort")"

inhoud() { (cd "$1" && for b in *; do [ ! -f "$b" ] || echo "$b $(sha256 "$b")"; done); }

geval() { # omschrijving, verwacht (slaagt|faalt), variant op de site, map, checksums, tekst in de uitvoer
  local uitkomst=faalt uitvoer voor
  mkdir -p "$4"
  voor=$(inhoud "$4")
  if uitvoer=$(IJW_XSD_MAP="$4" IJW_XSD_BASIS="$adres/$3" IJW_XSD_SHA256="$5" bash scripts/ci/ijw-xsd.sh 2>&1); then
    uitkomst=slaagt
  fi
  if [ "$uitkomst" != "$2" ] || ! echo "$uitvoer" | grep -q -- "$6"; then
    echo "FOUT: $1: $uitkomst, verwacht $2 met '$6'"; echo "$uitvoer" | sed 's/^/    /'; fouten=$((fouten + 1)); return
  fi
  if [ "$2" = slaagt ]; then
    for b in "${bestanden[@]}"; do
      cmp -s "$4/$b" "$site/goed/$b" || { echo "FOUT: $1: $b ontbreekt of is anders"; fouten=$((fouten + 1)); return; }
    done
  elif [ "$(inhoud "$4")" != "$voor" ]; then
    echo "FOUT: $1: na de weigering is de map veranderd"; fouten=$((fouten + 1)); return
  fi
  echo "ok: $1: $uitkomst"
}

geval "alle checksums kloppen" slaagt goed "$werk/leeg" "$goed" "5 van de 5"
geval "alles ligt er al: niets ophalen, ook als de site niets heeft" slaagt niets "$werk/leeg" "$goed" "liggen er al"
echo "oud" >"$werk/leeg/JW301.xsd"
geval "een bestand met een andere checksum in de map wordt vervangen" slaagt goed "$werk/leeg" "$goed" "1 van de 5"
geval "één bestand op de site is veranderd: niets komt in de map" faalt anders "$werk/anders" "$goed" "JW302.xsd heeft een andere sha256"
geval "één bestand is er niet: niets komt in de map" faalt onvolledig "$werk/onvolledig" "$goed" "JW302.xsd is niet op te halen"
geval "te weinig checksums" faalt goed "$werk/weinig" "abc" "geen 5 checksums"

if [ "$fouten" -gt 0 ]; then echo "FOUT: $fouten geval(len)"; exit 1; fi
echo "ok: ijw-xsd.sh neemt alleen bestanden met de juiste checksum"
