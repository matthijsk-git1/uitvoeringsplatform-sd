#!/bin/bash
# Test scripts/ci/zware-jobs-nodig.sh vooral op wat `ja` moet geven (LES-0007): een pad dat ten onrechte
# als documentatie telt, laat omgeving en images stil overslaan, en een overgeslagen job telt als
# geslaagd (LES-0003). Per soort pad buiten docs/ een geval; bij twijfel ja; één pad met code tussen
# tien documenten; en de paden die `nee` moeten geven, zodat een PR met alleen documentatie niet op de
# zware jobs wacht. Zelfde opbouw als scripts/ci/test-cluster-nodig.sh. Vereist alleen bash.
set -euo pipefail
cd "$(dirname "$0")/../.."
script=scripts/ci/zware-jobs-nodig.sh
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

echo "== Ja: alles buiten docs/ en buiten een .md in de root"
geval "app" ja "apps/werkplek/src/App.tsx"
geval "domeinlaag" ja "apps/api/src/wmo-melding/domain/melding.ts"
geval "unittest" ja "apps/api/src/wmo-melding/domain/melding.test.ts"
geval "pakket" ja "packages/design-system/src/Knop.tsx"
geval "specificatie" ja "tests/specificaties/wmo/melden.feature"
geval "schermenboek" ja "tests/schermenboek/start.mjs"
geval "infra" ja "infra/compose/docker-compose.yml"
geval "script van de pipeline" ja "scripts/ci/alles.sh"
geval "dit script zelf" ja "scripts/ci/zware-jobs-nodig.sh"
geval "workflow" ja ".github/workflows/ci.yml"
geval "dependabot" ja ".github/dependabot.yml"
geval "package.json" ja "package.json"
geval "lockfile" ja "pnpm-lock.yaml"
geval "configuratie in de root" ja "tsconfig.base.json"
geval ".nvmrc" ja ".nvmrc"
geval ".dockerignore" ja ".dockerignore"
geval "instellingen van Claude Code" ja ".claude/settings.json"
geval "regel voor agents (.md buiten de root)" ja ".claude/rules/testen.md"
geval ".md in een app (zit in de buildcontext van de images)" ja "apps/api/README.md"
geval ".md in een pakket" ja "packages/design-system/README.md"
geval ".md in infra" ja "infra/k8s/README.md"
geval ".md in tests" ja "tests/README.md"
geval "map die op docs lijkt" ja "docs2/a.md"
geval "map die op docs lijkt, zonder .md" ja "docsmap/a.txt"
geval "docs dieper in een andere map" ja "apps/api/docs/a.md"
geval "bestand dat docs heet" ja "docs"
geval "bestand in de root zonder .md" ja "LICENSE"
geval "hoofdletters in de extensie" ja "README.MD"
geval ".mdx in de root" ja "README.mdx"
geval "bestand dat op .md lijkt" ja "notities.md.ts"

echo "== Bij twijfel ja"
draai "lege invoer" ja printf ''
geval "alleen een lege regel" ja ""
geval "regel met een tab" ja "$(printf 'docs/a\tb.md')"
geval "regel met een carriage return" ja "$(printf 'docs/a.md\r')"
geval "regel met een escape-teken" ja "$(printf 'docs/\033[0ma.md')"
draai "NUL-byte" ja printf 'docs/a.md\000docs/b.md\n'
geval "absoluut pad" ja "/docs/a.md"
geval "pad met .." ja "docs/../apps/api/src/main.ts"
geval "pad dat met .. begint" ja "../docs/a.md"
geval "pad met ./" ja "./docs/a.md"
geval "lege padcomponent" ja "docs//a.md"
geval "map in plaats van bestand" ja "docs/"
geval "door git gequote pad" ja '"docs/\303\251n.md"'
geval "spatie aan het begin" ja " docs/a.md"
geval "spatie aan het eind" ja "docs/a.md "
geval "kapotte regel tussen documenten" ja "$(printf 'docs/a.md\n/etc/x\ndocs/b.md')"
leesfout=$(bash "$script" <&- 2>/dev/null) && status=0 || status=$?
controleer "gesloten stdin (leesfout)" ja "$leesfout" "$status" ""
leesfout=$(bash "$script" </ 2>/dev/null) && status=0 || status=$?
controleer "map als stdin (leesfout)" ja "$leesfout" "$status" ""

echo "== Eén pad met code tussen tien documenten"
tien="docs/adr/0021-lokaal-cluster-en-gitops.md
docs/adr/README.md
docs/bronnen/bronregister.md
docs/context/wmo-melding/regels.md
docs/lessen/LES-0003.md
docs/ontwerp/schermen/werkplek/werkvoorraad--gevuld.png
docs/voortgang/2026-12.md
README.md
CLAUDE.md
docs/github-actions-kostenplan.md"
geval "tien documenten" nee "$tien"
geval "code vooraan" ja "apps/bff/src/main.ts
$tien"
geval "code in het midden" ja "$(head -5 <<<"$tien")
tests/scenarios.ts
$(tail -5 <<<"$tien")"
geval "code achteraan" ja "$tien
pnpm-lock.yaml"
draai "code zonder newline aan het eind" ja printf 'docs/a.md\napps/api/src/main.ts'
geval "lege regel tussen documenten" nee "docs/a.md

docs/b.md"

echo "== Nee: een PR met alleen documentatie wacht niet op omgeving en images"
geval "document ondiep" nee "docs/eerste-opdracht.md"
geval "document diep" nee "docs/context/wmo-melding/wacht-op-plan/V-1-overdragen.md"
geval "nieuw document" nee "docs/nieuw/onderdeel.md"
geval "afbeelding van het schermenboek" nee "docs/ontwerp/schermen/portaal/melden--stap-1--telefoon.png"
geval "bestand in docs zonder .md" nee "docs/diagrammen/context.mmd"
geval "voorbeeldcasus (controles leest die, en draait altijd)" nee "docs/context/wmo-melding/golden-cases/GC-01.md"
geval "README in de root" nee "README.md"
geval "CLAUDE.md" nee "CLAUDE.md"
geval "nieuwe .md in de root" nee "CONTRIBUTING.md"
geval "document met een spatie in de naam" nee "docs/een bestand.md"
draai "document zonder newline aan het eind" nee printf 'docs/a.md'

echo "== Wat de regel veronderstelt"
# De regel klopt alleen zolang de build van de images docs/ niet ziet. Staat docs niet meer in
# .dockerignore, dan hoort docs/ ook niet meer in zware-jobs-nodig.sh.
if grep -qx 'docs' .dockerignore; then
  echo "ok: .dockerignore houdt docs/ buiten de buildcontext van de images"
else
  echo "FOUT: .dockerignore noemt docs niet meer; dan raakt een document de images en klopt zware-jobs-nodig.sh niet"
  fouten=$((fouten + 1))
fi

echo
if [ "$fouten" -gt 0 ]; then
  echo "FOUT: $fouten geval(len) van zware-jobs-nodig.sh faalden."
  exit 1
fi
echo "Alle gevallen van zware-jobs-nodig.sh goed."
