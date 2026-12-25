#!/bin/bash
# Test scripts/ci/wijzigingen.sh, de job wijzigingen van ci.yml, op een wegwerprepository met git: per soort pull
# request welke jobs draaien, en vooral wanneer alles moet draaien (LES-0007): een onbekende gebeurtenis, een diff
# die niet lukt, een BASE of HEAD die geen commit-SHA is, en op main een al-groen.mjs dat faalt of onzin zegt, of een
# push waarvan niet vaststaat dat hij alleen documentatie raakt. Een
# job die ten onrechte overslaat, telt als geslaagd (LES-0003). al-groen.mjs en poort.mjs zelf zijn getest in
# test-al-groen.sh en test-poort.sh; hier staat er een nep-`node` voor. Aan het eind: ci.yml en wijzigingen.sh noemen
# dezelfde jobs, dezelfde `if` en dezelfde cron, en ci.yml geeft de poort wat hij nodig heeft. Vereist bash en git.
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
tak clusterscript; schrijf scripts/cluster/op.sh; clusterscript=$(commit "een script van het cluster")
tak naar-docs; g mv apps/b.ts docs/b.md; naar_docs=$(commit "code wordt een document")
tak uit-docs; g mv docs/a.md apps/a.md; uit_docs=$(commit "een document wordt code")
tak leeg; leeg=$(g commit -q --allow-empty -m leeg >/dev/null; g rev-parse HEAD)
# Een commit die niet in de repository staat, in de vorm van een SHA.
onbekend=0123456789abcdef0123456789abcdef01234567

# De nep-node: doet wat al-groen.mjs op main en poort.mjs op een pull request zouden doen, met wat de test klaarzet.
# NEP_GROEN: de regels van al-groen.mjs op stdout; NEP_STATUS: de exitcode. NEP_POORT en NEP_POORT_STATUS: hetzelfde
# voor poort.mjs. Elke aanroep komt in het logboek.
mkdir -p "$werk/bin"
cat >"$werk/bin/node" <<'NEP'
#!/bin/bash
echo "$*" >>"$NEP_LOG"
case "$1" in --version) echo v0.0.0; exit 0 ;; esac
case "$1" in
  */poort.mjs)
    printf '%b' "$NEP_POORT"
    echo "de reden van de nep-poort" >&2
    exit "${NEP_POORT_STATUS:-0}"
    ;;
esac
printf '%b' "${NEP_GROEN:-}"
echo "de reden van de nep-node" >&2
exit "${NEP_STATUS:-0}"
NEP
chmod +x "$werk/bin/node"

JOBS="controles geheimen kwetsbaarheden sast images cluster images_van_anderen omgeving schermenboek omgeving_browser"

# Draait het script en vergelijkt de outputs. `verwacht`: tien woorden in de volgorde van JOBS, elk ja of nee.
# Voor een push naar main zet de test REF, VOOR en SHA; zonder die drie beslist op main alleen al-groen.mjs.
geval_jobs() { # omschrijving, verwacht, GEBEURTENIS, BASE, HEAD
  local omschrijving="$1" verwacht="" uit="$werk/uit" samenvatting="$werk/samenvatting" status=0 gekregen job i=0 woorden
  # shellcheck disable=SC2206 # tien woorden, bewust gesplitst
  woorden=($2)
  for job in $JOBS; do verwacht+="$job=${woorden[$i]:-ONTBREEKT} "; i=$((i + 1)); done
  : >"$uit"; : >"$samenvatting"; : >"$werk/node.log"
  PATH="$werk/bin:$PATH" NEP_LOG="$werk/node.log" NEP_GROEN="${GROEN:-}" NEP_STATUS="${STATUS:-0}" SCHEMA="${SCHEMA:-}" \
    NEP_POORT="${POORT-open\n}" NEP_POORT_STATUS="${POORT_STATUS:-0}" \
    REF="${REF:-}" VOOR="${VOOR:-}" SHA="${SHA:-}" \
    CONTROLE_ROOT="$repo" GEBEURTENIS="$3" BASE="$4" HEAD="$5" GITHUB_OUTPUT="$uit" GITHUB_STEP_SUMMARY="$samenvatting" \
    bash "$script" >"$werk/log" 2>&1 || status=$?
  scenarios_gekregen=$(sed -n 's/^cluster_scenarios=//p' "$uit" | tr '\n' ' ')
  gekregen=$(grep -v '^cluster_scenarios=' "$uit" | tr '\n' ' ')
  if [ "$status" -ne 0 ]; then
    echo "FOUT: $omschrijving: exitcode $status, verwacht 0"; sed 's/^/    /' "$werk/log"; fouten=$((fouten + 1))
  elif [ "$gekregen" != "$verwacht" ]; then
    echo "FOUT: $omschrijving: \"$gekregen\", verwacht \"$verwacht\""; sed 's/^/    /' "$werk/log"; fouten=$((fouten + 1))
  elif [ "$(grep -c '^- ' "$samenvatting")" -ne 10 ]; then
    echo "FOUT: $omschrijving: de samenvatting heeft niet tien regels"; sed 's/^/    /' "$samenvatting"; fouten=$((fouten + 1))
  else
    echo "ok: $omschrijving: $gekregen"
  fi
}
# Een pull request: controles en de scans draaien altijd; `verwacht` zegt de rest ("cluster zwaar images_van_anderen",
# waar zwaar voor images, omgeving, schermenboek en omgeving-browser staat). De poort is open, tenzij POORT iets anders zegt.
geval() { # omschrijving, verwacht, GEBEURTENIS, BASE, HEAD
  local c z a
  read -r c z a <<<"$2"
  geval_jobs "$1" "ja ja ja ja $z $c $a $z $z $z" "$3" "$4" "$5"
}
ALLES="ja ja ja ja ja ja nee ja ja ja" # buiten een pull request draait images-van-anderen nooit

echo "== Pull request: per soort wijziging"
geval "alleen documenten" "nee nee nee" pull_request "$basis" "$documenten"
geval "code buiten het cluster" "nee ja nee" pull_request "$basis" "$code"
geval "document en code" "nee ja nee" pull_request "$basis" "$gemengd"
geval "compose: cluster, zwaar en de images van anderen" "ja ja ja" pull_request "$basis" "$compose"
geval "document en de workflow" "ja ja ja" pull_request "$basis" "$workflow"
geval "code hernoemd naar docs/ (het verwijderde pad telt)" "nee ja nee" pull_request "$basis" "$naar_docs"
geval "document hernoemd naar apps/" "nee ja nee" pull_request "$basis" "$uit_docs"

echo "== De scenario's in cluster: de selectie alleen buiten de uitrol, en op main"
scenarios_zegt() { # omschrijving, verwacht: de output cluster_scenarios van het laatste geval
  if [ "$scenarios_gekregen" = "$2 " ]; then
    echo "ok: $1: cluster_scenarios=$2"
  else
    echo "FOUT: $1: cluster_scenarios is \"$scenarios_gekregen\", verwacht \"$2 \""; fouten=$((fouten + 1))
  fi
}
geval "code buiten het cluster" "nee ja nee" pull_request "$basis" "$code"
scenarios_zegt "een pull request met code buiten de uitrol" cluster
samenvatting_zegt() { # omschrijving, tekst, ja of nee
  local staat=nee
  ! grep -qF -- "$2" "$werk/samenvatting" || staat=ja
  if [ "$staat" = "$3" ]; then
    echo "ok: $1"
  else
    echo "FOUT: $1 (staat er: $staat, verwacht: $3)"; sed 's/^/    /' "$werk/samenvatting"; fouten=$((fouten + 1))
  fi
}
samenvatting_zegt "de samenvatting noemt de selectie" "Scenario's in \`cluster\`, als de job draait: **cluster**" ja
geval "document en de workflow" "ja ja ja" pull_request "$basis" "$workflow"
scenarios_zegt "de workflow is geen uitrol" cluster
geval "compose: cluster, zwaar en de images van anderen" "ja ja ja" pull_request "$basis" "$compose"
scenarios_zegt "een pad onder infra/" alle
geval "een script van het cluster" "ja ja nee" pull_request "$basis" "$clusterscript"
scenarios_zegt "een pad onder scripts/cluster/" alle
# Elk bestand in scripts/cluster/: alle scenario's, behalve de scripts die in cluster.sh pas na de scenario's draaien
# (ADR-0021, aanvulling 2026-12-25). Een nieuw script telt als uitrol tot iemand het hier en in wijzigingen.sh toevoegt.
NA_DE_SCENARIOS="back-up.sh herstel.sh herstelzaken.sh oefen-herstel.sh oefen-uitval.sh vernietig.sh"
na_paden=()
for naam in $NA_DE_SCENARIOS; do na_paden+=("scripts/cluster/$naam"); done
tak herstel-en-oefeningen; schrijf docs/a.md "${na_paden[@]}"; na=$(commit "alle scripts die na de scenario's draaien")
geval "alleen scripts die na de scenario's draaien" "ja ja nee" pull_request "$basis" "$na"
scenarios_zegt "alleen scripts die na de scenario's draaien ($NA_DE_SCENARIOS)" cluster
for bestand in scripts/cluster/* scripts/cluster/een-nieuw-script.sh; do
  naam="${bestand##*/}"
  [[ " $NA_DE_SCENARIOS " != *" $naam "* ]] || continue
  tak "cluster-$naam"; schrijf "$bestand"; alleen=$(commit "alleen $naam")
  geval "alleen $naam" "ja ja nee" pull_request "$basis" "$alleen"
  scenarios_zegt "alleen $naam" alle
done
tak herstel-en-op; schrijf scripts/cluster/herstel.sh scripts/cluster/op.sh; herstel_en_op=$(commit "herstel en uitrol")
geval "een herstelscript en de uitrol" "ja ja nee" pull_request "$basis" "$herstel_en_op"
scenarios_zegt "een herstelscript en de uitrol" alle
tak op-en-uitval; schrijf scripts/cluster/op.sh scripts/cluster/oefen-uitval.sh scripts/cluster/vernietig.sh
op_en_uitval=$(commit "uitrol en oefening")
geval "de uitrol en daarna in de lijst een oefening" "ja ja nee" pull_request "$basis" "$op_en_uitval"
scenarios_zegt "de uitrol en daarna in de lijst een oefening" alle
# De uitzondering klopt alleen zolang die scripts niets doen voor of tijdens de scenario's: niet in cluster.sh tot en
# met specificaties.sh, en niet vanuit een script dat dan draait.
roept_aan() { # script, op stdin de tekst: staat er een regel die dit script uitvoert of inleest?
  # Geen grep -q: die stopt bij de eerste treffer, en met pipefail telt de afgebroken eerste grep dan als "nee".
  grep -v '^ *#' | grep -cE "(^|[^[:alnum:]_])(bash|source|\\.) +[^ ]*${1//./\\.}([^[:alnum:]]|\$)" >/dev/null
}
tot_en_met_scenarios=$(sed '/^bash scripts\/cluster\/specificaties\.sh/q' scripts/ci/cluster.sh)
if ! printf '%s\n' "$tot_en_met_scenarios" | roept_aan specificaties.sh || ! roept_aan oefen-herstel.sh <scripts/ci/cluster.sh; then
  echo "FOUT: cluster.sh roept specificaties.sh of oefen-herstel.sh niet meer aan zoals deze test verwacht"; fouten=$((fouten + 1))
fi
for naam in $NA_DE_SCENARIOS; do
  te_vroeg=""
  [ -f "scripts/cluster/$naam" ] || te_vroeg="bestaat niet meer"
  ! printf '%s\n' "$tot_en_met_scenarios" | roept_aan "$naam" || te_vroeg="draait in cluster.sh voor of tijdens de scenario's"
  for bestand in op gedeeld controleer-afscherming netwerkcontroles specificaties; do
    ! roept_aan "$naam" <"scripts/cluster/$bestand.sh" || te_vroeg="wordt gebruikt door $bestand.sh"
  done
  if [ -n "$te_vroeg" ]; then
    echo "FOUT: $naam $te_vroeg, en hoort dan bij de uitrol"; fouten=$((fouten + 1))
  else
    echo "ok: $naam draait pas na de scenario's"
  fi
done
geval "pull request zonder wijziging" "ja ja ja" pull_request "$basis" "$leeg"
scenarios_zegt "geen gewijzigd pad" alle
geval "BASE leeg" "ja ja ja" pull_request "" "$documenten"
scenarios_zegt "een diff die niet kan" alle
POORT='dicht\n' geval "de poort is dicht, code buiten het cluster" "nee nee nee" pull_request "$basis" "$code"
scenarios_zegt "de poort verandert de keuze niet" cluster
REF=refs/heads/main geval_jobs "push naar main" "$ALLES" push "" ""
scenarios_zegt "een push naar main" cluster
REF=refs/heads/andere-tak geval_jobs "push naar een andere tak" "$ALLES" push "" ""
scenarios_zegt "een push naar een andere tak" alle
geval_jobs "push zonder REF" "$ALLES" push "" ""
scenarios_zegt "een push zonder REF" alle
SCHEMA='0 6 * * 1' geval_jobs "de wekelijkse volle run" "$ALLES" schedule "" ""
scenarios_zegt "de wekelijkse run" alle
samenvatting_zegt "de samenvatting noemt alle scenario's" "Scenario's in \`cluster\`, als de job draait: **alle**" ja
geval_jobs "workflow_dispatch" "$ALLES" workflow_dispatch "" ""
scenarios_zegt "een handmatige run" alle
geval_jobs "geen gebeurtenis" "$ALLES" "" "$basis" "$documenten"
scenarios_zegt "geen gebeurtenis" alle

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

echo "== Een pull request vraagt al-groen.mjs nooit"
GROEN='controles\t7\nomgeving\t7\n' geval "pull request, ook als al-groen iets zou zeggen" "nee ja nee" pull_request "$basis" "$code"
if grep -q 'al-groen' "$werk/node.log"; then
  echo "FOUT: al-groen.mjs is aangeroepen op een pull request"; fouten=$((fouten + 1))
else
  echo "ok: al-groen.mjs is niet aangeroepen op een pull request"
fi

echo "== De poort: dicht slaat de zware jobs over, en alleen die"
geval "de poort is open: de paden beslissen" "ja ja ja" pull_request "$basis" "$compose"
if grep -q 'poort.mjs' "$werk/node.log"; then
  echo "ok: poort.mjs is aangeroepen op een pull request"
else
  echo "FOUT: poort.mjs is niet aangeroepen op een pull request"; fouten=$((fouten + 1))
fi
samenvatting_zegt "de samenvatting zegt dat de poort open is" "De poort is open (de reden van de nep-poort)." ja
samenvatting_zegt "bij een open poort geen aanwijzing voor de volle run" "Voor de volle run" nee
POORT='dicht\n' geval "de poort is dicht: geen zware job, wel controles en de scans" "nee nee nee" pull_request "$basis" "$compose"
samenvatting_zegt "de samenvatting zegt dat de poort dicht is" "De poort is dicht (de reden van de nep-poort)." ja
samenvatting_zegt "bij een dichte poort staat hoe je de volle run krijgt" 'het label `volle-run`' ja
samenvatting_zegt "een job die de poort overslaat, noemt de poort als reden" '`omgeving`: **nee** (de poort is dicht: de reden van de nep-poort)' ja
POORT='dicht\n' geval "de poort is dicht, code buiten het cluster" "nee nee nee" pull_request "$basis" "$code"
POORT='dicht\n' geval "de poort is dicht, alleen documenten" "nee nee nee" pull_request "$basis" "$documenten"
samenvatting_zegt "een job die de paden al oversloegen, houdt die reden" '`omgeving`: **nee** (de poort is dicht' nee

echo "== De poort: bij twijfel open"
POORT='dicht\n' POORT_STATUS=1 geval "poort.mjs faalt, ook al zei het dicht" "ja ja ja" pull_request "$basis" "$compose"
POORT='dicht\n' POORT_STATUS=127 geval "node ontbreekt" "ja ja ja" pull_request "$basis" "$compose"
POORT='' geval "poort.mjs zegt niets" "ja ja ja" pull_request "$basis" "$compose"
POORT='DICHT\n' geval "poort.mjs zegt DICHT" "ja ja ja" pull_request "$basis" "$compose"
POORT='dicht maar\n' geval "poort.mjs zegt meer dan één woord" "ja ja ja" pull_request "$basis" "$compose"
POORT='dicht\ndicht\n' geval "poort.mjs zegt twee regels" "ja ja ja" pull_request "$basis" "$compose"
POORT='open\ndicht\n' geval "poort.mjs zegt open en dicht" "ja ja ja" pull_request "$basis" "$compose"
POORT='nee\n' geval "poort.mjs zegt nee" "ja ja ja" pull_request "$basis" "$compose"
POORT='dicht\n' geval "BASE leeg: alles draait, wat de poort ook zegt" "ja ja ja" pull_request "" "$compose"
if grep -q 'poort.mjs' "$werk/node.log"; then
  echo "FOUT: poort.mjs is aangeroepen terwijl de paden al twijfel gaven"; fouten=$((fouten + 1))
else
  echo "ok: bij twijfel over de paden is poort.mjs niet aangeroepen"
fi

echo "== De poort geldt alleen op een pull request"
for gebeurtenis in push schedule workflow_dispatch merge_group; do
  POORT='dicht\n' geval_jobs "$gebeurtenis, ook als de poort dicht zou zeggen" "$ALLES" "$gebeurtenis" "$basis" "$compose"
  if grep -q 'poort.mjs' "$werk/node.log"; then
    echo "FOUT: poort.mjs is aangeroepen bij $gebeurtenis"; fouten=$((fouten + 1))
  else
    echo "ok: poort.mjs is niet aangeroepen bij $gebeurtenis"
  fi
  samenvatting_zegt "$gebeurtenis: de samenvatting noemt de poort niet" "De poort" nee
done

echo "== Een andere gebeurtenis: altijd alles (images-van-anderen alleen op een pull request)"
geval_jobs "workflow_dispatch" "$ALLES" workflow_dispatch "" ""
geval_jobs "merge_group" "$ALLES" merge_group "$basis" "$documenten"
geval_jobs "onbekende gebeurtenis" "$ALLES" pull_request_target "$basis" "$documenten"
geval_jobs "geen gebeurtenis" "$ALLES" "" "$basis" "$documenten"
GROEN='controles\t7\nomgeving\t7\n' geval_jobs "workflow_dispatch, ook als al-groen iets zou zeggen" "$ALLES" workflow_dispatch "" ""

echo "== De schedule: dagelijks alleen de scans, anders alles"
SCHEMA='37 5 * * 0,2-6' geval_jobs "de dagelijkse scan" "nee nee ja nee ja nee nee nee nee nee" schedule "" ""
SCHEMA='0 6 * * 1' geval_jobs "de wekelijkse volle run" "$ALLES" schedule "" ""
SCHEMA='' geval_jobs "een schedule zonder cron" "$ALLES" schedule "" ""
SCHEMA='37 5 * * 0,2-6 ' geval_jobs "een cron die er alleen op lijkt" "$ALLES" schedule "" ""
SCHEMA='37 5 * * 0,2-6' geval_jobs "de cron van de dagelijkse scan bij een andere gebeurtenis" "$ALLES" workflow_dispatch "" ""
SCHEMA='37 5 * * 0,2-6' geval "de cron van de dagelijkse scan bij een pull request" "nee ja nee" pull_request "$basis" "$code"

echo "== Een push naar main: overslaan wat al-groen.mjs noemt, en alleen dat"
geval_jobs "al-groen noemt niets" "$ALLES" push "" ""
if grep -q 'al-groen.mjs' "$werk/node.log"; then
  echo "ok: al-groen.mjs is aangeroepen op een push"
else
  echo "FOUT: al-groen.mjs is niet aangeroepen op een push"; fouten=$((fouten + 1))
fi
GROEN='controles\t7\ngeheimen\t7\nkwetsbaarheden\t7\nsast\t7\nimages\t7\ncluster\t7\nomgeving\t7\nschermenboek\t7\nomgeving-browser\t7\nwijzigingen\t7\n' \
  geval_jobs "alles al groen" "nee nee nee nee nee nee nee nee nee nee" push "" ""
GROEN='controles\t7\ngeheimen\t7\nkwetsbaarheden\t7\nsast\t7\nimages\t7\nomgeving\t7\nschermenboek\t7\nomgeving-browser\t7\n' \
  geval_jobs "de pull request sloeg cluster over: cluster draait op main" "nee nee nee nee nee ja nee nee nee nee" push "" ""
GROEN='omgeving\t48182233040\n' geval_jobs "alleen omgeving al groen: omgeving-browser draait" "ja ja ja ja ja ja nee nee ja ja" push "" ""
if grep -q 'run 48182233040' "$werk/samenvatting"; then
  echo "ok: de samenvatting noemt de run van de pull request"
else
  echo "FOUT: de samenvatting noemt de run niet"; sed 's/^/    /' "$werk/samenvatting"; fouten=$((fouten + 1))
fi
GROEN='omgeving-browser\t7\n' geval_jobs "alleen omgeving-browser al groen: omgeving draait" "ja ja ja ja ja ja nee ja ja nee" push "" ""
GROEN='omgeving_browser\t7\n' geval_jobs "de naam van de output is niet de naam van de job" "$ALLES" push "" ""

echo "== Een push naar main: bij twijfel alles"
GROEN='controles\t7\nomgeving\t7\n' STATUS=1 geval_jobs "al-groen faalt, ook al noemde het jobs" "$ALLES" push "" ""
GROEN='controles\t7\nomgeving\t7\n' STATUS=127 geval_jobs "node ontbreekt" "$ALLES" push "" ""
GROEN='onbekend\t7\nimages-van-anderen\t7\nimages_van_anderen\t7\nwijzigingen\t7\n' \
  geval_jobs "namen die geen job zijn" "$ALLES" push "" ""
GROEN='controles\nomgeving\t\nsast\tzeven\nimages\t7\textra\ncluster 7\n' \
  geval_jobs "regels in een andere vorm (geen run, geen getal, een veld te veel, een spatie)" "$ALLES" push "" ""
GROEN='controles omgeving sast\t7\n' geval_jobs "meer namen op één regel" "$ALLES" push "" ""
GROEN='*\t7\n' geval_jobs "een jokerteken als naam" "$ALLES" push "" ""
GROEN='ja\t7\nnee\t7\n' geval_jobs "ja en nee als naam" "$ALLES" push "" ""

echo "== Een push naar main met alleen documentatie: de zware jobs slaan over, en alleen die"
MAIN=refs/heads/main
REF=$MAIN VOOR=$basis SHA=$documenten geval_jobs "alleen documenten, niets al groen" "ja ja ja ja nee nee nee nee nee nee" push "" ""
samenvatting_zegt "een job die zo overslaat, noemt de documentatie als reden" '`omgeving`: **nee** (main: alleen documentatie sinds de vorige commit' ja
samenvatting_zegt "controles noemt de documentatie niet als reden" '`controles`: **nee**' nee
GROEN='controles\t7\ngeheimen\t7\nkwetsbaarheden\t7\nsast\t7\n' REF=$MAIN VOOR=$basis SHA=$documenten \
  geval_jobs "alleen documenten, de lichte jobs al groen op de pull request" "nee nee nee nee nee nee nee nee nee nee" push "" ""
GROEN='omgeving\t48182233040\n' REF=$MAIN VOOR=$basis SHA=$documenten \
  geval_jobs "alleen documenten, omgeving al groen" "ja ja ja ja nee nee nee nee nee nee" push "" ""
samenvatting_zegt "een job die al groen was, houdt die reden" '`omgeving`: **nee** (al groen op de pull request, op dezelfde inhoud (run 48182233040))' ja
GROEN='controles\t7\n' STATUS=1 REF=$MAIN VOOR=$basis SHA=$documenten \
  geval_jobs "alleen documenten, al-groen faalt: de paden beslissen nog" "ja ja ja ja nee nee nee nee nee nee" push "" ""

echo "== Een push naar main: bij twijfel over de paden alles"
REF=$MAIN VOOR=$basis SHA=$code geval_jobs "code" "$ALLES" push "" ""
REF=$MAIN VOOR=$basis SHA=$gemengd geval_jobs "document en code" "$ALLES" push "" ""
REF=$MAIN VOOR=$basis SHA=$workflow geval_jobs "document en de workflow" "$ALLES" push "" ""
REF=$MAIN VOOR=$basis SHA=$naar_docs geval_jobs "code hernoemd naar docs/" "$ALLES" push "" ""
REF=$MAIN VOOR=$basis SHA=$uit_docs geval_jobs "document hernoemd naar apps/" "$ALLES" push "" ""
REF=$MAIN VOOR=$basis SHA=$leeg geval_jobs "een push zonder wijziging" "$ALLES" push "" ""
REF=$MAIN VOOR=$code SHA=$documenten geval_jobs "documenten erbij, maar de code van de vorige commit weg" "$ALLES" push "" ""
REF=refs/heads/andere-tak VOOR=$basis SHA=$documenten geval_jobs "een andere tak dan main" "$ALLES" push "" ""
REF=refs/tags/main VOOR=$basis SHA=$documenten geval_jobs "een tag die main heet" "$ALLES" push "" ""
REF='' VOOR=$basis SHA=$documenten geval_jobs "REF leeg" "$ALLES" push "" ""
REF=$MAIN VOOR='' SHA=$documenten geval_jobs "VOOR leeg" "$ALLES" push "" ""
REF=$MAIN VOOR=$basis SHA='' geval_jobs "SHA leeg" "$ALLES" push "" ""
REF=$MAIN VOOR=0000000000000000000000000000000000000000 SHA=$documenten geval_jobs "VOOR is alleen nullen (een nieuwe tak)" "$ALLES" push "" ""
REF=$MAIN VOOR=$onbekend SHA=$documenten geval_jobs "VOOR staat niet in de repository" "$ALLES" push "" ""
REF=$MAIN VOOR=$basis SHA=$onbekend geval_jobs "SHA staat niet in de repository" "$ALLES" push "" ""
REF=$MAIN VOOR=code SHA=$documenten geval_jobs "VOOR is een taknaam, geen SHA" "$ALLES" push "" ""
REF=$MAIN VOOR=$basis SHA=${documenten:0:12} geval_jobs "SHA is een ingekorte SHA" "$ALLES" push "" ""
REF=$MAIN VOOR="--output=$werk/geschreven-push" SHA=$documenten geval_jobs "VOOR is een optie van git" "$ALLES" push "" ""
if [ -e "$werk/geschreven-push" ]; then
  echo "FOUT: een VOOR die een optie is, is aan git doorgegeven ($werk/geschreven-push bestaat)"; fouten=$((fouten + 1))
else
  echo "ok: een VOOR die een optie is, bereikt git niet"
fi
echt="$repo"; repo="$werk/geen-repo"
REF=$MAIN VOOR=$basis SHA=$documenten geval_jobs "CONTROLE_ROOT is geen repository" "$ALLES" push "" ""
repo="$echt"

echo "== Alleen documentatie telt alleen op een push"
for gebeurtenis in schedule workflow_dispatch merge_group; do
  REF=$MAIN VOOR=$basis SHA=$documenten geval_jobs "$gebeurtenis met alleen documenten sinds VOOR" "$ALLES" "$gebeurtenis" "" ""
done

echo "== ci.yml en wijzigingen.sh zeggen hetzelfde"
workflow=.github/workflows/ci.yml
# De jobs: elke sleutel op twee spaties onder `jobs:`.
in_workflow=$(awk '/^jobs:$/ { binnen = 1; next } binnen && /^  [a-z][a-z0-9-]*:$/ { sub(/^  /, ""); sub(/:$/, ""); print }' "$workflow" | sort | tr '\n' ' ')
verwacht=$(printf '%s\n' $JOBS wijzigingen | tr _ - | sort | tr '\n' ' ')
if [ "$in_workflow" = "$verwacht" ]; then
  echo "ok: ci.yml heeft precies de jobs die wijzigingen.sh kent"
else
  echo "FOUT: ci.yml heeft de jobs \"$in_workflow\", wijzigingen.sh kent \"$verwacht\". Een nieuwe job krijgt een regel in JOBS, een output en een if."
  fouten=$((fouten + 1))
fi
blok() { # job: de regels van die job in ci.yml
  awk -v job="$1" '$0 == "  " job ":" { binnen = 1; next } binnen && /^  [a-z][a-z0-9-]*:$/ { exit } binnen' "$workflow"
}
for output in $JOBS; do
  job=$(tr _ - <<<"$output")
  als="    if: \${{ !cancelled() && (needs.wijzigingen.result != 'success' || needs.wijzigingen.outputs.$output != 'nee') }}"
  # Alleen cluster heeft een uitzondering: het label cluster op de pull request.
  [ "$job" != cluster ] || als="    if: \${{ !cancelled() && (needs.wijzigingen.result != 'success' || needs.wijzigingen.outputs.cluster != 'nee' || contains(github.event.pull_request.labels.*.name, 'cluster')) }}"
  if ! blok "$job" | grep -qxF '    needs: wijzigingen'; then
    echo "FOUT: de job $job in ci.yml heeft geen \`needs: wijzigingen\`"; fouten=$((fouten + 1))
  elif [ "$(blok "$job" | grep -c '^    if:')" -ne 1 ] || ! blok "$job" | grep -qxF -- "$als"; then
    echo "FOUT: de job $job in ci.yml heeft niet precies deze regel:"; echo "$als"; fouten=$((fouten + 1))
  elif ! blok wijzigingen | grep -qxF "      $output: \${{ steps.besluit.outputs.$output }}"; then
    echo "FOUT: de job wijzigingen in ci.yml geeft de output $output niet door"; fouten=$((fouten + 1))
  else
    echo "ok: $job draait op de output $output, en ook als wijzigingen faalt"
  fi
done
if blok wijzigingen | grep -q '^    \(needs\|if\):'; then
  echo "FOUT: de job wijzigingen zelf mag geen needs of if hebben"; fouten=$((fouten + 1))
else
  echo "ok: de job wijzigingen draait altijd"
fi
# De scenario's in cluster: de output komt door, en de limiet en SCENARIOS hangen aan precies dezelfde voorwaarde.
selectie="needs.wijzigingen.outputs.cluster_scenarios == 'cluster' && !contains(github.event.pull_request.labels.*.name, 'cluster')"
if ! blok wijzigingen | grep -qxF '      cluster_scenarios: ${{ steps.besluit.outputs.cluster_scenarios }}'; then
  echo "FOUT: de job wijzigingen in ci.yml geeft de output cluster_scenarios niet door"; fouten=$((fouten + 1))
elif ! blok cluster | grep -qxF "    timeout-minutes: \${{ ($selectie) && 25 || 35 }}"; then
  echo "FOUT: de job cluster heeft niet de limiet van 25 minuten met de selectie en 35 met alles"; fouten=$((fouten + 1))
elif ! blok cluster | grep -qxF "          SCENARIOS: \${{ ($selectie) && 'cluster' || 'alle' }}"; then
  echo "FOUT: de job cluster geeft SCENARIOS niet door op de output cluster_scenarios en het label cluster"; fouten=$((fouten + 1))
else
  echo "ok: cluster draait de selectie alleen als wijzigingen dat zegt en het label cluster er niet is"
fi
# De browserjobs halen niets op bij de pakketserver van Ubuntu: die was soms zo traag dat de job op zijn limiet afbrak.
for job in cluster omgeving omgeving-browser schermenboek; do
  if blok "$job" | grep -v '^ *#' | grep -qE -- '--with-deps|install-deps|apt(-get)? '; then
    echo "FOUT: de job $job in ci.yml installeert pakketten van Ubuntu; de runner heeft de bibliotheken voor Chromium al"; fouten=$((fouten + 1))
  elif [ "$(blok "$job" | grep -c '^        run: pnpm --filter @uitvoeringsplatform/acceptatietests exec playwright install chromium$')" -ne 1 ]; then
    echo "FOUT: de job $job in ci.yml installeert Chromium niet precies één keer"; fouten=$((fouten + 1))
  else
    echo "ok: de job $job installeert alleen Chromium, zonder pakketten van Ubuntu"
  fi
done
# De omgevingstest in twee jobs (aanvulling 2026-12-21): elk een eigen deel, samen alles, en een deel dat het script
# niet kent faalt voor er iets start (anders draait een job ongemerkt niets, of alles dubbel; LES-0003, LES-0007).
omgevingstest=scripts/ci/test-omgeving.sh
for paar in "omgeving basis" "omgeving-browser browser"; do
  read -r job deel <<<"$paar"
  if [ "$(blok "$job" | grep -c "^        run: bash $omgevingstest\$")" -eq 1 ] &&
    [ "$(blok "$job" | grep -c '^          OMGEVING_DEEL:')" -eq 1 ] &&
    blok "$job" | grep -qxF "          OMGEVING_DEEL: $deel"; then
    echo "ok: de job $job draait de omgevingstest met OMGEVING_DEEL=$deel"
  else
    echo "FOUT: de job $job in ci.yml draait $omgevingstest niet precies één keer met OMGEVING_DEEL: $deel"; fouten=$((fouten + 1))
  fi
done
for deel in onzin basis,browser BASIS " "; do
  status=0
  # Zonder Docker in het pad: komt het script voorbij de keuze, dan faalt het met 1 op "Docker draait".
  uitvoer=$(OMGEVING_DEEL="$deel" PATH="$werk/bin:/usr/bin:/bin" GITHUB_STEP_SUMMARY="" bash "$omgevingstest" 2>&1) || status=$?
  if [ "$status" -eq 2 ] && grep -q "OMGEVING_DEEL is \"$deel\"; verwacht alles, basis of browser" <<<"$uitvoer"; then
    echo "ok: de omgevingstest weigert OMGEVING_DEEL=\"$deel\" voor er iets start"
  else
    echo "FOUT: de omgevingstest weigert OMGEVING_DEEL=\"$deel\" niet met exitcode 2 (kreeg $status): $uitvoer"; fouten=$((fouten + 1))
  fi
done
# De poort: welke jobs zwaar zijn, en wat ci.yml ervoor moet meegeven.
zwaar=$(sed -n 's/^ZWAAR="\(.*\)"$/\1/p' "$script")
if [ "$zwaar" = "images cluster images_van_anderen omgeving schermenboek omgeving_browser" ]; then
  echo "ok: zwaar zijn images, cluster, images-van-anderen, omgeving, schermenboek en omgeving-browser; controles en de scans van de broncode niet"
else
  echo "FOUT: ZWAAR in wijzigingen.sh is \"$zwaar\": controles, geheimen, kwetsbaarheden en sast draaien op elke push (ADR-0021)"
  fouten=$((fouten + 1))
fi
if grep -qxF '    types: [opened, synchronize, reopened, labeled, ready_for_review]' "$workflow"; then
  echo "ok: ci.yml start ook op ready_for_review (anders draait de volle run niet als de draft klaar is)"
else
  echo "FOUT: ci.yml start niet op precies opened, synchronize, reopened, labeled en ready_for_review"; fouten=$((fouten + 1))
fi
for regel in '      pull-requests: read' '          PR: ${{ github.event.pull_request.number }}' \
  '          HEAD: ${{ github.event.pull_request.head.sha }}' '          GH_TOKEN: ${{ github.token }}'; do
  if blok wijzigingen | grep -qxF -- "$regel"; then
    echo "ok: de job wijzigingen heeft \"${regel#"${regel%%[! ]*}"}\""
  else
    echo "FOUT: de job wijzigingen in ci.yml mist de regel \"$regel\" (poort.mjs heeft hem nodig)"; fouten=$((fouten + 1))
  fi
done
dagelijks=$(sed -n "s/^DAGELIJKS='\(.*\)'\$/\1/p" "$script")
if [ -n "$dagelijks" ] && grep -qxF "    - cron: '$dagelijks'" "$workflow"; then
  echo "ok: de cron van de dagelijkse scan staat zo in ci.yml ($dagelijks)"
else
  echo "FOUT: de cron DAGELIJKS uit wijzigingen.sh (\"$dagelijks\") staat niet letterlijk in ci.yml: dan draait de dagelijkse run alles"
  fouten=$((fouten + 1))
fi

echo
if [ "$fouten" -gt 0 ]; then
  echo "FOUT: $fouten geval(len) van wijzigingen.sh faalden."
  exit 1
fi
echo "Alle gevallen van wijzigingen.sh goed."
