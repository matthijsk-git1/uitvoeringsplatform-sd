#!/bin/bash
# De job wijzigingen van ci.yml: zegt per groep jobs of ze voor deze gebeurtenis moeten draaien
# (ADR-0021, aanvullingen 2026-11-12 en 2026-12-08; ADR-0022, aanvulling 2026-12-08). Schrijft naar
# GITHUB_OUTPUT, elk precies `ja` of `nee`:
#   cluster             de job cluster                  (scripts/ci/cluster-nodig.sh)
#   zwaar               de jobs omgeving en images      (scripts/ci/zware-jobs-nodig.sh)
#   images_van_anderen  de job images-van-anderen       (scripts/ci/images-van-anderen-nodig.sh)
# en per antwoord een regel met de reden naar GITHUB_STEP_SUMMARY. Exitcode altijd 0.
#
# Op een pull request: de gewijzigde paden tussen BASE en HEAD (`git diff --name-only --no-renames`,
# zodat van een hernoemd bestand ook het oude pad telt) door elk van de drie scripts. Bij twijfel
# `ja`: een andere gebeurtenis (main, de schedule, handmatig: altijd volledig), een BASE of HEAD die
# geen volledige commit-SHA is, een diff die faalt, of een script dat iets anders zegt dan ja of nee.
# Een job die ten onrechte overslaat, telt als geslaagd (LES-0003).
#
# Leest GEBEURTENIS, BASE en HEAD uit de omgeving; de workflow geeft ze via env, niet als expressie in
# run (tegen injectie). CONTROLE_ROOT is de repository voor git (standaard deze). Getest in
# scripts/ci/test-wijzigingen.sh.
set -uo pipefail
hier="$(cd "$(dirname "$0")" && pwd)"
repo="${CONTROLE_ROOT:-$hier/../..}"
uit="${GITHUB_OUTPUT:-/dev/stdout}"
samenvatting="${GITHUB_STEP_SUMMARY:-/dev/null}"
gebeurtenis="${GEBEURTENIS:-}"
basis="${BASE:-}"
kop="${HEAD:-}"

# Alleen een volledige SHA (SHA-1 of SHA-256) gaat naar git: geen taknaam, geen optie.
sha() { # tekst
  [[ "$1" =~ ^([0-9a-f]{40}|[0-9a-f]{64})$ ]]
}

paden=""
twijfel=""
if [ "$gebeurtenis" != pull_request ]; then
  twijfel="${gebeurtenis:-geen gebeurtenis}: altijd volledig"
elif ! sha "$basis" || ! sha "$kop"; then
  twijfel="BASE of HEAD is geen commit-SHA: bij twijfel ja"
elif ! paden=$(git -C "$repo" diff --name-only --no-renames "$basis...$kop" 2>/dev/null); then
  twijfel="git diff faalde: bij twijfel ja"
fi

reden_bestand=$(mktemp "${TMPDIR:-/tmp}/wijzigingen.XXXXXX") || reden_bestand=/dev/null
trap '[ "$reden_bestand" = /dev/null ] || rm -f "$reden_bestand"' EXIT

besluit() { # naam van de output, script
  local naam="$1" script="$2" antwoord reden
  if [ -n "$twijfel" ]; then
    antwoord=ja
    reden="$twijfel"
  else
    antwoord=$(printf '%s\n' "$paden" | bash "$hier/$script" 2>"$reden_bestand")
    reden=$(tail -1 "$reden_bestand")
  fi
  # Alles wat geen ja of nee is, wordt ja.
  if [ "$antwoord" != ja ] && [ "$antwoord" != nee ]; then
    antwoord=ja
    reden="$script gaf geen ja of nee: bij twijfel ja"
  fi
  echo "$naam=$antwoord" >>"$uit"
  echo "- \`$naam\`: **$antwoord** ($reden)" >>"$samenvatting"
  echo "$naam: $antwoord ($reden)"
}

besluit cluster cluster-nodig.sh
besluit zwaar zware-jobs-nodig.sh
besluit images_van_anderen images-van-anderen-nodig.sh
exit 0
