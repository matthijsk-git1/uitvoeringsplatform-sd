#!/bin/bash
# Test scripts/ci/wijzigingen.sh, de job wijzigingen van ci.yml, op een wegwerprepository met git: per
# soort pull request welke jobs draaien, en vooral wanneer alles moet draaien (LES-0007): een andere
# gebeurtenis dan pull_request, een diff die niet lukt, en een BASE of HEAD die geen commit-SHA is. Een
# job die ten onrechte overslaat, telt als geslaagd (LES-0003). Vereist bash en git.
set -euo pipefail
cd "$(dirname "$0")/../.."
script="$PWD/scripts/ci/wijzigingen.sh"
fouten=0

werk=$(mktemp -d)
trap 'rm -rf "$werk"' EXIT
repo="$werk/repo"
g() { git -C "$repo" -c user.name=test -c user.email=test@example.invalid -c commit.gpgsign=false "$@"; }
schrijf() { # pad...: zet in elk pad een nieuwe regel
  local pad
  for pad in "$@"; do
    mkdir -p "$repo/$(dirname "$pad")"
    echo "regel $RANDOM" >>"$repo/$pad"
  done
}
commit() { # omschrijving: alles vastleggen; geeft de SHA
  g add -A >/dev/null
  g commit -q -m "$1" >/dev/null
  g rev-parse HEAD
}
tak() { # naam: een nieuwe tak vanaf de basis
  g checkout -q -B "$1" "$basis"
}

git init -q "$repo"
schrijf docs/a.md README.md apps/api/src/x.ts apps/b.ts infra/compose/docker-compose.yml .github/workflows/ci.yml
basis=$(commit basis)

tak documenten; schrijf docs/a.md docs/nieuw/b.md README.md; documenten=$(commit documenten)
tak code; schrijf apps/api/src/x.ts; code=$(commit code)
tak gemengd; schrijf docs/a.md apps/api/src/x.ts; gemengd=$(commit gemengd)
tak compose; schrijf infra/compose/docker-compose.yml; compose=$(commit compose)
tak workflow; schrijf docs/a.md .github/workflows/ci.yml; workflow=$(commit workflow)
tak naar-docs; g mv apps/b.ts docs/b.md; naar_docs=$(commit "code wordt een document")
tak uit-docs; g mv docs/a.md apps/a.md; uit_docs=$(commit "een document wordt code")
tak leeg; leeg=$(g commit -q --allow-empty -m leeg >/dev/null; g rev-parse HEAD)
# Een commit die niet in de repository staat, in de vorm van een SHA.
onbekend=0123456789abcdef0123456789abcdef01234567

geval() { # omschrijving, verwacht ("cluster zwaar images_van_anderen", elk ja of nee), GEBEURTENIS, BASE, HEAD
  local omschrijving="$1" verwacht="$2" uit="$werk/uit" samenvatting="$werk/samenvatting" status=0 gekregen
  : >"$uit"; : >"$samenvatting"
  CONTROLE_ROOT="$repo" GEBEURTENIS="$3" BASE="$4" HEAD="$5" GITHUB_OUTPUT="$uit" GITHUB_STEP_SUMMARY="$samenvatting" \
    bash "$script" >"$werk/log" 2>&1 || status=$?
  gekregen=$(tr '\n' ' ' <"$uit")
  # shellcheck disable=SC2086 # drie woorden, bewust gesplitst
  verwacht=$(printf 'cluster=%s zwaar=%s images_van_anderen=%s ' $verwacht)
  if [ "$status" -ne 0 ]; then
    echo "FOUT: $omschrijving: exitcode $status, verwacht 0"; sed 's/^/    /' "$werk/log"; fouten=$((fouten + 1))
  elif [ "$gekregen" != "$verwacht" ]; then
    echo "FOUT: $omschrijving: \"$gekregen\", verwacht \"$verwacht\""; sed 's/^/    /' "$werk/log"; fouten=$((fouten + 1))
  elif [ "$(grep -c '^- ' "$samenvatting")" -ne 3 ]; then
    echo "FOUT: $omschrijving: de samenvatting heeft niet drie regels"; sed 's/^/    /' "$samenvatting"; fouten=$((fouten + 1))
  else
    echo "ok: $omschrijving: $gekregen"
  fi
}

echo "== Pull request: per soort wijziging"
geval "alleen documenten" "nee nee nee" pull_request "$basis" "$documenten"
geval "code buiten het cluster" "nee ja nee" pull_request "$basis" "$code"
geval "document en code" "nee ja nee" pull_request "$basis" "$gemengd"
geval "compose: cluster, zwaar en de images van anderen" "ja ja ja" pull_request "$basis" "$compose"
geval "document en de workflow" "ja ja ja" pull_request "$basis" "$workflow"
geval "code hernoemd naar docs/ (het verwijderde pad telt)" "nee ja nee" pull_request "$basis" "$naar_docs"
geval "document hernoemd naar apps/" "nee ja nee" pull_request "$basis" "$uit_docs"

echo "== Bij twijfel alles"
geval "pull request zonder wijziging" "ja ja ja" pull_request "$basis" "$leeg"
geval "BASE staat niet in de repository" "ja ja ja" pull_request "$onbekend" "$documenten"
geval "HEAD staat niet in de repository" "ja ja ja" pull_request "$basis" "$onbekend"
geval "BASE leeg" "ja ja ja" pull_request "" "$documenten"
geval "HEAD leeg" "ja ja ja" pull_request "$basis" ""
geval "BASE is een taknaam, geen SHA" "ja ja ja" pull_request documenten "$documenten"
geval "HEAD is een ingekorte SHA" "ja ja ja" pull_request "$basis" "${documenten:0:12}"
geval "BASE met hoofdletters" "ja ja ja" pull_request "$(tr a-f A-F <<<"$basis")" "$documenten"
geval "BASE is een optie van git" "ja ja ja" pull_request "--output=$werk/geschreven" "$documenten"
if [ -e "$werk/geschreven" ]; then
  echo "FOUT: een BASE die een optie is, is aan git doorgegeven ($werk/geschreven bestaat)"; fouten=$((fouten + 1))
else
  echo "ok: een BASE die een optie is, bereikt git niet"
fi
echt="$repo"; repo="$werk/geen-repo"; mkdir -p "$repo"
geval "CONTROLE_ROOT is geen repository" "ja ja ja" pull_request "$basis" "$documenten"
repo="$echt"

echo "== Een andere gebeurtenis: altijd alles"
geval "push naar main" "ja ja ja" push "$basis" "$documenten"
geval "schedule" "ja ja ja" schedule "" ""
geval "workflow_dispatch" "ja ja ja" workflow_dispatch "" ""
geval "merge_group" "ja ja ja" merge_group "$basis" "$documenten"
geval "onbekende gebeurtenis" "ja ja ja" pull_request_target "$basis" "$documenten"
geval "geen gebeurtenis" "ja ja ja" "" "$basis" "$documenten"

echo
if [ "$fouten" -gt 0 ]; then
  echo "FOUT: $fouten geval(len) van wijzigingen.sh faalden."
  exit 1
fi
echo "Alle gevallen van wijzigingen.sh goed."
