#!/bin/bash
# Test scripts/ci/cluster-nodig.sh vooral op wat `ja` moet geven (LES-0007): een gemist pad laat de
# job cluster stil overslaan, en een overgeslagen job telt als geslaagd (LES-0003). Per patroon een
# ondiep pad, een diep pad en een nieuw bestand; bij twijfel ja; en een paar paden die `nee` moeten
# geven, zodat een gewone PR niet op het cluster wacht. Vereist alleen bash.
set -euo pipefail
cd "$(dirname "$0")/../.."
script=scripts/ci/cluster-nodig.sh
fouten=0

inspringen() { local regel; while IFS= read -r regel; do echo "    $regel"; done <<<"$1"; }
controleer() { # omschrijving, verwacht (ja|nee), uitvoer, exitcode, stderr
  if [ "$4" -ne 0 ]; then
    echo "FOUT: $1: exitcode $4, verwacht 0"; inspringen "$5"; fouten=$((fouten + 1))
  elif [ "$3" != "$2" ]; then
    echo "FOUT: $1: \"$3\", verwacht $2"; inspringen "$5"; fouten=$((fouten + 1))
  else
    echo "ok: $1: $3"
  fi
}
draai() { # omschrijving, verwacht, commando dat de invoer schrijft...
  local omschrijving="$1" verwacht="$2" uit status=0 fout
  shift 2
  fout=$(mktemp)
  uit=$("$@" | bash "$script" 2>"$fout") || status=$?
  controleer "$omschrijving" "$verwacht" "$uit" "$status" "$(cat "$fout")"
  rm -f "$fout"
}
geval() { # omschrijving, verwacht (ja|nee), invoer (paden, één per regel)
  draai "$1" "$2" printf '%s\n' "$3"
}

echo "== Elk patroon: ondiep, diep en een nieuw bestand"
geval "infra ondiep" ja "infra/README.md"
geval "infra diep (nginx-template)" ja "infra/images/nginx/default.conf.template"
geval "infra diep (k8s overlay)" ja "infra/k8s/overlays/lokaal/platform/kustomization.yaml"
geval "infra nieuw bestand" ja "infra/nieuw/onderdeel.yaml"
geval "scripts/cluster ondiep" ja "scripts/cluster/op.sh"
geval "scripts/cluster diep" ja "scripts/cluster/lib/gedeeld.sh"
geval "scripts/cluster nieuw bestand" ja "scripts/cluster/nieuw.sh"
geval "scripts/ci/cluster.sh" ja "scripts/ci/cluster.sh"
geval "scripts/ci/cluster-tools.sh" ja "scripts/ci/cluster-tools.sh"
geval "scripts/ci/cluster-nodig.sh zelf" ja "scripts/ci/cluster-nodig.sh"
geval "scripts/ci/cluster nieuw bestand" ja "scripts/ci/cluster-nieuw.sh"
geval "apps/bff ondiep" ja "apps/bff/package.json"
geval "apps/bff diep" ja "apps/bff/src/auth/oidc-aanbieder.ts"
geval "apps/bff nieuw bestand" ja "apps/bff/src/nieuw/iets.ts"
geval "migraties ondiep" ja "apps/api/src/database/migraties/index.ts"
geval "migraties diep" ja "apps/api/src/database/migraties/oud/0001.ts"
geval "migraties nieuw bestand" ja "apps/api/src/database/migraties/0099-nieuw.ts"
geval "gemeente ondiep" ja "apps/api/src/gemeente/gemeente-databases.ts"
geval "gemeente diep" ja "apps/api/src/gemeente/tls/certificaat.ts"
geval "gemeente nieuw bestand" ja "apps/api/src/gemeente/nieuw.ts"
geval "objectopslag ondiep" ja "apps/api/src/objectopslag/s3-client.ts"
geval "objectopslag diep" ja "apps/api/src/objectopslag/https/agent.ts"
geval "objectopslag nieuw bestand" ja "apps/api/src/objectopslag/nieuw.ts"
geval "smtp ondiep" ja "apps/api/src/kennisgeving/adapters/smtp/smtp-mailer.ts"
geval "smtp diep" ja "apps/api/src/kennisgeving/adapters/smtp/tls/opties.ts"
geval "smtp nieuw bestand" ja "apps/api/src/kennisgeving/adapters/smtp/nieuw.ts"
geval "kennisgever ondiep" ja "apps/api/src/kennisgever/main.ts"
geval "kennisgever diep" ja "apps/api/src/kennisgever/ronde/plan.ts"
geval "kennisgever nieuw bestand" ja "apps/api/src/kennisgever/nieuw.ts"
geval "ketenverzender" ja "apps/api/src/ketenverzender/main.ts"
geval "betaalproces" ja "apps/api/src/betaler/main.ts"
geval "nagebootst financieel systeem" ja "apps/api/src/financieel-nagebootst/server.ts"
geval "main.ts van de API" ja "apps/api/src/main.ts"
geval "pnpm-lock.yaml" ja "pnpm-lock.yaml"
geval "workflow ondiep" ja ".github/workflows/ci.yml"
geval "workflow diep" ja ".github/workflows/deel/stap.yml"
geval "workflow nieuw bestand" ja ".github/workflows/nieuw.yml"
geval "browserdriver ondiep" ja "tests/drivers/browser/index.ts"
geval "browserdriver diep" ja "tests/drivers/browser/werkplek/pagina.ts"
geval "browserdriver nieuw bestand" ja "tests/drivers/browser/nieuw.ts"
geval "databasedriver ondiep" ja "tests/drivers/database/testgegevens-via-de-database.ts"
geval "databasedriver diep" ja "tests/drivers/database/deel/verbinding.ts"
geval "databasedriver nieuw bestand" ja "tests/drivers/database/nieuw.ts"
geval "apidriver" ja "tests/drivers/api/werkplek.ts"
geval "driver los in tests/drivers" ja "tests/drivers/context.ts"
geval "drivers nieuwe map" ja "tests/drivers/nieuw/iets.ts"
geval "stappen ondiep" ja "tests/stappen/serenity.ts"
geval "stappen diep" ja "tests/stappen/wmo/melden.stappen.ts"
geval "stappen nieuw bestand" ja "tests/stappen/nieuw.stappen.ts"
geval "dsl ondiep" ja "tests/dsl/melding.ts"
geval "dsl diep" ja "tests/dsl/portaal/vragen.ts"
geval "de lijsten met scenario's, met de selectie voor het cluster" ja "tests/scenarios.ts"
geval "de keuze van de scenario's in Cucumber" ja "tests/cucumber.mjs"
geval "dsl nieuw bestand" ja "tests/dsl/nieuw.ts"
geval "axe ondiep" ja "tests/toegankelijkheid/werkplek.ts"
geval "axe diep" ja "tests/toegankelijkheid/werkplek/toestanden.ts"
geval "axe nieuw bestand" ja "tests/toegankelijkheid/nieuw.ts"
geval "terug na uitloggen" ja "tests/veiligheid/terug-na-uitloggen.ts"
geval "veiligheid nieuw bestand" ja "tests/veiligheid/nieuw.ts"

echo "== Bij twijfel ja"
draai "lege invoer" ja printf ''
geval "alleen een lege regel" ja ""
geval "regel met een tab" ja "$(printf 'docs/a\tb.md')"
geval "regel met een carriage return" ja "$(printf 'docs/a.md\r')"
geval "regel met een escape-teken" ja "$(printf 'docs/\033[0ma.md')"
draai "NUL-byte" ja printf 'docs/a.md\000infra/x\n'
geval "absoluut pad" ja "/etc/passwd"
geval "pad met .." ja "docs/../infra/x.yaml"
geval "pad dat met .. begint" ja "../buiten.txt"
geval "pad met ./" ja "./docs/a.md"
geval "lege padcomponent" ja "docs//a.md"
geval "map in plaats van bestand" ja "docs/"
geval "door git gequote pad" ja '"docs/\303\251n.md"'
geval "spatie aan het begin" ja " docs/a.md"
geval "kapotte regel tussen gewone paden" ja "$(printf 'docs/a.md\n/etc/x\ndocs/b.md')"
leesfout=$(bash "$script" <&- 2>/dev/null) && status=0 || status=$?
controleer "gesloten stdin (leesfout)" ja "$leesfout" "$status" ""
leesfout=$(bash "$script" </ 2>/dev/null) && status=0 || status=$?
controleer "map als stdin (leesfout)" ja "$leesfout" "$status" ""

echo "== Eén relevant pad tussen tien andere"
tien="docs/a.md
docs/b.md
apps/werkplek/src/App.tsx
apps/portaal/src/main.tsx
apps/api/src/wmo-melding/domain/melding.ts
README.md
CLAUDE.md
tests/specificaties/wmo/melden.feature
apps/api/src/ik/ik.controller.ts
package.json"
geval "tien irrelevante paden" nee "$tien"
geval "relevant pad vooraan" ja "apps/bff/src/main.ts
$tien"
geval "relevant pad in het midden" ja "$(head -5 <<<"$tien")
infra/compose/docker-compose.yml
$(tail -5 <<<"$tien")"
geval "relevant pad achteraan" ja "$tien
pnpm-lock.yaml"
draai "relevant pad zonder newline aan het eind" ja printf 'docs/a.md\ninfra/x.yaml'
geval "lege regel tussen paden" nee "docs/a.md

docs/b.md"

echo "== Nee: een gewone PR wacht niet op het cluster"
geval "domeinlaag" nee "apps/api/src/wmo-melding/domain/melding.ts"
geval "unittest" nee "apps/api/src/wmo-melding/domain/melding.test.ts"
geval "document in docs" nee "docs/adr/0021-lokaal-cluster-en-gitops.md"
geval "specificatie" nee "tests/specificaties/wmo/melden.feature"
geval "werkplek" nee "apps/werkplek/src/schermen/Werkvoorraad.tsx"
geval "map die op de drivers lijkt" nee "tests/drivers-oud/x.ts"
geval "map die op de stappen lijkt" nee "tests/stappenplan/x.ts"
geval "map die op de dsl lijkt" nee "tests/dsl2/x.ts"
geval "schermenboek" nee "tests/schermenboek/start.mjs"
geval "de controle van de scenario's" nee "tests/controleer-scenarios.ts"
geval "andere adapter van de API" nee "apps/api/src/wmo-melding/adapters/database/meldingen.ts"
geval "unittest naast main.ts" nee "apps/api/src/main.test.ts"
geval "map die op infra lijkt" nee "infrastructuur/x.yaml"
geval "infra dieper in een andere map" nee "docs/infra/x.md"
geval "map die op apps/bff lijkt" nee "apps/bff2/x.ts"
geval "ander script in scripts/ci" nee "scripts/ci/alles.sh"
geval "pad met een spatie erin" nee "docs/een bestand.md"

echo
if [ "$fouten" -gt 0 ]; then
  echo "FOUT: $fouten geval(len) van cluster-nodig.sh faalden."
  exit 1
fi
echo "Alle gevallen van cluster-nodig.sh goed."
