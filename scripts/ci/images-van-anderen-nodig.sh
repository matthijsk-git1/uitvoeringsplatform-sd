#!/bin/bash
# Zegt of de scan van de images van anderen op een pull request moet draaien (ADR-0022, aanvulling
# 2026-11-12). Leest paden van stdin, één per regel, zoals `git diff --name-only`. Schrijft precies
# `ja` of `nee` op stdout; de reden gaat naar stderr. Exitcode altijd 0.
#
# `ja` als minstens één pad een image van anderen raakt, of de scan zelf. Bij twijfel ook `ja`: lege
# invoer, een regel die geen gewoon pad is, of een leesfout. Liever een keer te veel scannen dan een
# bump met een nieuwe kwetsbaarheid groen laten. Zelfde opbouw als scripts/ci/cluster-nodig.sh.
# Getest in scripts/ci/test-controles.sh.
set -uo pipefail

relevant() { # pad
  case "$1" in
    # Waar de images van anderen staan; controleer-k8s-images.mjs houdt ze gelijk.
    infra/compose/docker-compose.yml) return 0 ;;
    infra/k8s/base/basis/*) return 0 ;;
    # De scan zelf: lijst, uitslag, uitzonderingen, Trivy, de handtekening en de workflow.
    scripts/ci/images-van-anderen*) return 0 ;;
    # Waar cosign voor de handtekening vandaan komt.
    scripts/ci/cluster-tools.sh) return 0 ;;
    scripts/ci/issue-images-van-anderen.sh) return 0 ;;
    scripts/ci/controleer-uitzonderingen-images.mjs) return 0 ;;
    scripts/ci/trivy/*) return 0 ;;
    .github/workflows/images-van-anderen.yml) return 0 ;;
    # Sinds 2026-12-08 draait de scan op een pull request als job images-van-anderen in ci.yml.
    .github/workflows/ci.yml) return 0 ;;
  esac
  return 1
}

# Een regel die geen gewoon, relatief pad in de repository is. Git zet een pad met vreemde tekens
# tussen aanhalingstekens; ook dat is twijfel.
kapot() { # regel
  case "$1" in
    *[[:cntrl:]]*) return 0 ;;               # stuurteken (ook tab en carriage return)
    /*) return 0 ;;                           # absoluut pad
    \"*) return 0 ;;                          # door git gequote
    [[:space:]]* | *[[:space:]]) return 0 ;;  # spatie aan het begin of eind
    */) return 0 ;;                           # eindigt op een map
    *//*) return 0 ;;                         # lege padcomponent
    . | ./* | */. | */./*) return 0 ;;        # component .
    .. | ../* | */.. | */../*) return 0 ;;    # component ..
  esac
  return 1
}

antwoord() { # ja|nee, reden
  echo "images-van-anderen-nodig: $1: $2" >&2
  echo "$1"
  exit 0
}

tmp="${TMPDIR:-/tmp}"
invoer=$(mktemp "${tmp%/}/images-van-anderen-nodig.XXXXXX") || antwoord ja "geen tijdelijk bestand"
trap 'rm -f "$invoer"' EXIT
cat >"$invoer" || antwoord ja "leesfout op stdin"

# Een NUL-byte valt anders stil weg bij read.
grootte=$(wc -c <"$invoer") || antwoord ja "leesfout"
zonder_nul=$(tr -d '\000' <"$invoer" | wc -c) || antwoord ja "leesfout"
[ "$grootte" -eq "$zonder_nul" ] || antwoord ja "NUL-byte in de invoer"

paden=0
eerste=""
while IFS= read -r regel || [ -n "$regel" ]; do
  [ -z "$regel" ] && continue
  kapot "$regel" && antwoord ja "geen gewoon pad: $(printf '%q' "$regel")"
  paden=$((paden + 1))
  [ -z "$eerste" ] && relevant "$regel" && eerste="$regel"
done <"$invoer"

[ "$paden" -gt 0 ] || antwoord ja "geen enkel pad"
[ -n "$eerste" ] && antwoord ja "$eerste"
antwoord nee "geen van de $paden paden raakt een image van anderen of de scan"
