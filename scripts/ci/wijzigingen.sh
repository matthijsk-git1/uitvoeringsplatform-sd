#!/bin/bash
# De job wijzigingen van ci.yml: zegt per job of hij voor deze gebeurtenis moet draaien (ADR-0021, aanvullingen
# 2026-11-12, 2026-12-08, twee van 2026-12-09, 2026-12-10, 2026-12-12, 2026-12-21 en 2026-12-25; ADR-0022, aanvulling 2026-12-08). Schrijft naar GITHUB_OUTPUT per job
# precies `ja` (draaien) of `nee` (overslaan): controles, geheimen, kwetsbaarheden, sast, images, cluster,
# images_van_anderen (de job images-van-anderen), omgeving, schermenboek en omgeving_browser (de job omgeving-browser). Per job een regel met de reden naar
# GITHUB_STEP_SUMMARY. Daarnaast cluster_scenarios: `cluster` (de selectie) of `alle`. Exitcode altijd 0.
#
# Een pull request: de gewijzigde paden tussen BASE en HEAD (`git diff --name-only --no-renames`, zodat van een
#   hernoemd bestand ook het oude pad telt) door cluster-nodig.sh (cluster), zware-jobs-nodig.sh (omgeving,
#   omgeving-browser, schermenboek en images) en images-van-anderen-nodig.sh (images-van-anderen). controles en de scans draaien altijd.
#   Daarna de poort (poort.mjs, daar staan de voorwaarden): de zware jobs (ZWAAR hieronder) slaan over zolang de
#   pull request toch niet gemerged kan worden: een draft, of achter op main. Met het label volle-run draaien ze wel.
# Een push naar main: een job slaat over als hij op de pull request al groen was op precies dezelfde inhoud
#   (al-groen.mjs, daar staan de voorwaarden). cluster draait dus als de pull request hem oversloeg.
#   Daarna de paden tussen VOOR en SHA (de vorige en de nieuwe commit van main): is elk pad documentatie
#   (zware-jobs-nodig.sh), dan slaan omgeving, omgeving-browser, schermenboek, images en cluster ook over; geen van de vijf leest docs/. Na een
#   pull request met alleen documentatie draaien ze dus ook op main niet. controles en de scans beslist alleen
#   al-groen.mjs.
# De dagelijkse schedule (DAGELIJKS hieronder, dezelfde regel als in ci.yml): alleen kwetsbaarheden en images, zodat
#   een nieuwe kwetsbaarheid in wat al op main staat binnen een dag boven komt. Elke andere schedule (de wekelijkse)
#   en een handmatige run: alles.
# images-van-anderen draait alleen op een pull request; main heeft de dagelijkse workflow `images van anderen`.
#
# Bij twijfel `ja`: een BASE of HEAD die geen volledige commit-SHA is, een diff die faalt, een script dat iets anders
# zegt dan verwacht, een onbekende gebeurtenis, een poort.mjs dat faalt, en op main een andere tak, een VOOR of SHA
# die geen commit-SHA is of een push zonder gewijzigd pad. Een job die ten onrechte overslaat, telt als
# geslaagd (LES-0003).
#
# Leest GEBEURTENIS, BASE, HEAD en SCHEMA (github.event.schedule) uit de omgeving, en op een push REF, SHA en VOOR;
# geeft REF, SHA, VOOR, GITHUB_REPOSITORY en GH_TOKEN door aan al-groen.mjs, en PR, HEAD, GITHUB_REPOSITORY en GH_TOKEN aan poort.mjs; de
# workflow geeft ze via env, niet als expressie in run (tegen injectie). CONTROLE_ROOT is de repository voor git
# (standaard deze). Getest in scripts/ci/test-wijzigingen.sh. Vereist bash en git, en node en gh (zonder die twee
# draait alles).
set -uo pipefail
hier="$(cd "$(dirname "$0")" && pwd)"
repo="${CONTROLE_ROOT:-$hier/../..}"
uit="${GITHUB_OUTPUT:-/dev/stdout}"
samenvatting="${GITHUB_STEP_SUMMARY:-/dev/null}"
gebeurtenis="${GEBEURTENIS:-}"
basis="${BASE:-}"
kop="${HEAD:-}"

# De cron van de dagelijkse scan, letterlijk zoals in ci.yml (test-wijzigingen.sh bewaakt dat ze gelijk zijn).
DAGELIJKS='37 5 * * 0,2-6'
# De jobs van ci.yml, behalve wijzigingen zelf, met de naam van hun output: de naam van de job met _ voor -
# (test-wijzigingen.sh bewaakt de lijst).
JOBS="controles geheimen kwetsbaarheden sast images cluster images_van_anderen omgeving schermenboek omgeving_browser"
# De zware jobs: die slaan over zolang de poort dicht is. controles en de scans van de broncode draaien op elke push.
ZWAAR="images cluster images_van_anderen omgeving schermenboek omgeving_browser"
# Wat op main ook overslaat als de push alleen documentatie raakt: geen van de vijf leest docs/ of een .md in de root
# (schermenboek --controle schrijft niets in docs/ontwerp/schermen/ en leest er niets).
# controles (leest docs/adr/ en docs/context/) en de scans van de broncode horen hier niet bij.
ALLEEN_DOCUMENTATIE="images cluster omgeving schermenboek omgeving_browser"
# De poort van deze pull request, voor de samenvatting; leeg buiten een pull request.
poort=""
# Welke scenario's de job cluster via de browser draait (output cluster_scenarios; aanvulling 2026-12-12): `cluster`
# is de selectie IN_HET_CLUSTER uit tests/scenarios.ts, `alle` is alles. Alleen een pull request die de uitrol zelf
# niet raakt (UITROL hieronder) en een push naar main krijgen de selectie; al het andere, en elke twijfel, `alle`.
# Het label cluster op de pull request geeft ook alles; dat leest ci.yml zelf, zoals bij de `if` van de job.
scenarios=alle
scenarios_reden="${gebeurtenis:-geen gebeurtenis}: altijd alle scenario's"
# Een pad dat de uitrol zelf verandert: daar komt een fout die alleen het cluster vindt het vaakst vandaan. Niet de
# scripts voor back-up, herstel, vernietigen en de oefeningen: die draaien in cluster.sh pas na de scenario's en
# veranderen daar dus niets aan (aanvulling 2026-12-25; test-wijzigingen.sh bewaakt dat). De job oefent ze ook met de selectie.
uitrol() { # pad
  case "$1" in
    scripts/cluster/back-up.sh | scripts/cluster/herstel.sh | scripts/cluster/herstelzaken.sh) return 1 ;;
    scripts/cluster/oefen-herstel.sh | scripts/cluster/oefen-uitval.sh | scripts/cluster/vernietig.sh) return 1 ;;
    infra/* | scripts/cluster/*) return 0 ;;
  esac
  return 1
}

# Per job een variabele antwoord_<job> en reden_<job>; geen associatieve array, die kent de bash van macOS niet.
zet() { # job, ja of nee, reden
  printf -v "antwoord_$1" '%s' "$2"
  printf -v "reden_$1" '%s' "$3"
}
antwoord() { # job
  local naam="antwoord_$1"
  printf '%s' "${!naam}"
}
reden() { # job
  local naam="reden_$1"
  printf '%s' "${!naam}"
}

# Alleen een volledige SHA (SHA-1 of SHA-256) gaat naar git: geen taknaam, geen optie.
sha() { # tekst
  [[ "$1" =~ ^([0-9a-f]{40}|[0-9a-f]{64})$ ]]
}

tijdelijk=$(mktemp -d "${TMPDIR:-/tmp}/wijzigingen.XXXXXX") || tijdelijk=""
trap '[ -z "$tijdelijk" ] || rm -rf "$tijdelijk"' EXIT

# Het begin: alles draait. Daarna zegt elke tak hieronder alleen waar hij zeker van is.
for job in $JOBS; do zet "$job" ja "${gebeurtenis:-geen gebeurtenis}: altijd volledig"; done
[ "$gebeurtenis" = pull_request ] || zet images_van_anderen nee "alleen op een pull request; main heeft de dagelijkse scan"

# Vraagt een van de -nodig-scripts of de paden van deze pull request de job raken.
vraag() { # script, job...
  local script="$1" uitkomst waarom job
  shift
  uitkomst=$(printf '%s\n' "$paden" | bash "$hier/$script" 2>"$tijdelijk/reden")
  waarom=$(tail -1 "$tijdelijk/reden")
  # Alles wat geen ja of nee is, wordt ja.
  if [ "$uitkomst" != ja ] && [ "$uitkomst" != nee ]; then
    uitkomst=ja
    waarom="$script gaf geen ja of nee: bij twijfel ja"
  fi
  for job in "$@"; do zet "$job" "$uitkomst" "$waarom"; done
}

case "$gebeurtenis" in
  pull_request)
    paden=""
    twijfel=""
    if ! sha "$basis" || ! sha "$kop"; then
      twijfel="BASE of HEAD is geen commit-SHA: bij twijfel ja"
    elif ! paden=$(git -C "$repo" diff --name-only --no-renames "$basis...$kop" 2>/dev/null); then
      twijfel="git diff faalde: bij twijfel ja"
    fi
    if [ -n "$twijfel" ] || [ -z "$tijdelijk" ]; then
      for job in $JOBS; do zet "$job" ja "${twijfel:-geen tijdelijke map: bij twijfel ja}"; done
    else
      for job in controles geheimen kwetsbaarheden sast; do zet "$job" ja "altijd op een pull request"; done
      vraag cluster-nodig.sh cluster
      vraag zware-jobs-nodig.sh images omgeving schermenboek omgeving_browser
      vraag images-van-anderen-nodig.sh images_van_anderen
      # De selectie alleen als er paden zijn en elk pad een gewoon pad buiten de uitrol is.
      scenarios=cluster
      scenarios_reden="geen pad raakt de uitrol (infra/, scripts/cluster/ zonder herstel en oefeningen): de selectie IN_HET_CLUSTER"
      [ -n "$paden" ] || { scenarios=alle; scenarios_reden="geen gewijzigd pad: bij twijfel alle scenario's"; }
      while IFS= read -r pad; do
        if [ -z "$pad" ] || [[ "$pad" == [\"/]* ]] || [[ "$pad" == *[[:cntrl:]]* ]]; then
          scenarios=alle
          scenarios_reden="een regel die geen gewoon pad is: bij twijfel alle scenario's"
        elif uitrol "$pad"; then
          scenarios=alle
          scenarios_reden="$pad raakt de uitrol: alle scenario's"
        fi
      done <<<"$paden"
      # De poort. Alleen precies `dicht` van een poort.mjs dat slaagt, sluit hem; al het andere is open.
      poort="open (poort.mjs gaf geen antwoord: bij twijfel open)"
      if stand=$(node "$hier/poort.mjs" 2>"$tijdelijk/reden"); then
        waarom=$(tail -1 "$tijdelijk/reden")
        case "$stand" in
          dicht)
            poort="dicht ($waarom)"
            for job in $ZWAAR; do
              [ "$(antwoord "$job")" != ja ] || zet "$job" nee "de poort is dicht: $waarom"
            done
            ;;
          open) poort="open ($waarom)" ;;
          *) poort="open (poort.mjs gaf geen open of dicht: bij twijfel open)" ;;
        esac
      fi
    fi
    ;;
  push)
    # al-groen.mjs schrijft per job die mag overslaan `<job><tab><run-ID>`. Faalt het, of is er geen tijdelijke map,
    # dan telt geen enkele regel. Een naam buiten JOBS of een regel in een andere vorm wordt genegeerd. al-groen.mjs
    # noemt de job zoals hij in ci.yml heet (omgeving-browser); JOBS noemt de output (omgeving_browser).
    waarom="al-groen.mjs gaf geen antwoord: bij twijfel ja"
    if [ -n "$tijdelijk" ] && node "$hier/al-groen.mjs" >"$tijdelijk/groen" 2>"$tijdelijk/reden"; then
      waarom=$(tail -1 "$tijdelijk/reden")
      while IFS=$'\t' read -r naam run rest; do
        [ -z "$rest" ] && [[ "$run" =~ ^[0-9]+$ ]] || continue
        for job in $JOBS; do
          # images-van-anderen draait niet op main; daar valt niets over te slaan.
          [ "$job" != images_van_anderen ] && [ "${job//_/-}" = "$naam" ] || continue
          zet "$job" nee "al groen op de pull request, op dezelfde inhoud (run $run)"
        done
      done <"$tijdelijk/groen"
    fi
    for job in $JOBS; do
      [ "$(antwoord "$job")" = nee ] || zet "$job" ja "main: $waarom"
    done
    # cluster draait op main alleen als de pull request hem oversloeg: dan raakte geen pad het cluster.
    if [ "${REF:-}" = refs/heads/main ]; then
      scenarios=cluster
      scenarios_reden="main: de selectie IN_HET_CLUSTER; alle scenario's in de wekelijkse run"
    fi
    # Alleen documentatie sinds de vorige commit van main. De tree van VOOR tegen die van SHA, niet de commits
    # ertussen: het gaat om wat er nu anders staat dan toen main voor het laatst getoetst is. Alleen precies `nee`
    # van zware-jobs-nodig.sh slaat over; een VOOR van alleen nullen (een nieuwe tak) of een diff die faalt niet.
    if [ "${REF:-}" = refs/heads/main ] && sha "${VOOR:-}" && sha "${SHA:-}" && [ -n "$tijdelijk" ] &&
      paden=$(git -C "$repo" diff --name-only --no-renames "$VOOR" "$SHA" 2>/dev/null) &&
      [ "$(printf '%s\n' "$paden" | bash "$hier/zware-jobs-nodig.sh" 2>"$tijdelijk/reden")" = nee ]; then
      waarom=$(tail -1 "$tijdelijk/reden")
      for job in $ALLEEN_DOCUMENTATIE; do
        [ "$(antwoord "$job")" = nee ] ||
          zet "$job" nee "main: alleen documentatie sinds de vorige commit (${waarom#zware-jobs-nodig: nee: })"
      done
    fi
    ;;
  schedule)
    if [ "${SCHEMA:-}" = "$DAGELIJKS" ]; then
      for job in $JOBS; do zet "$job" nee "dagelijkse scan: alleen kwetsbaarheden en images"; done
      zet kwetsbaarheden ja "dagelijkse scan"
      zet images ja "dagelijkse scan"
    fi
    ;;
esac

for job in $JOBS; do
  echo "$job=$(antwoord "$job")" >>"$uit"
  echo "- \`$job\`: **$(antwoord "$job")** ($(reden "$job"))" >>"$samenvatting"
  echo "$job: $(antwoord "$job") ($(reden "$job"))"
done
echo "cluster_scenarios=$scenarios" >>"$uit"
echo "cluster_scenarios: $scenarios ($scenarios_reden)"
{
  echo
  echo "Scenario's in \`cluster\`, als de job draait: **$scenarios** ($scenarios_reden). Met het label \`cluster\` altijd alle."
} >>"$samenvatting"
if [ -n "$poort" ]; then
  echo "poort: $poort"
  {
    echo
    echo "De poort is $poort."
    case "$poort" in
      dicht*) echo "Voor de volle run: zet de pull request op \"klaar voor review\" en werk hem bij met main, of geef hem het label \`volle-run\`." ;;
    esac
  } >>"$samenvatting"
fi
# Voor wie de log leest: node en gh zijn nodig voor al-groen.mjs (main) en poort.mjs (een pull request). Ontbreekt er
# een, dan draait alles.
gh_versie=$(gh --version 2>/dev/null | head -1)
echo "gereedschap: node $(node --version 2>/dev/null || echo ontbreekt), ${gh_versie:-gh ontbreekt}"
exit 0
