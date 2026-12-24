#!/bin/bash
# Zegt of de zware jobs omgeving, omgeving-browser, schermenboek en images moeten draaien voor een set gewijzigde paden (ADR-0021,
# aanvullingen 2026-12-08 en 2026-12-12). Op een push naar main ook voor cluster: de paden sinds de vorige commit van main
# (aanvulling 2026-12-10). Leest paden van stdin, één per regel, zoals `git diff --name-only`. Schrijft
# precies `ja` of `nee` op stdout; de reden gaat naar stderr. Exitcode altijd 0.
#
# Andersom dan scripts/ci/cluster-nodig.sh: hier staat wat mag overslaan, niet wat moet draaien. `nee`
# alleen als elk pad documentatie is. Eén pad daarbuiten: `ja`. Bij twijfel ook `ja`: lege invoer, een
# regel die geen gewoon pad is, of een leesfout. Liever een keer te veel draaien dan een fout missen
# (LES-0003). De job controles en de scans (geheimen, kwetsbaarheden, sast) draaien altijd, ook op een
# pull request met alleen documentatie. Zelfde opbouw als scripts/ci/cluster-nodig.sh. Getest in
# scripts/ci/test-zware-jobs-nodig.sh.
set -uo pipefail

# Wat omgeving, omgeving-browser, schermenboek en images niet lezen. In `case` matcht `*` ook een `/`, dus `docs/*` is alles onder
# docs/, hoe diep ook.
documentatie() { # pad
  case "$1" in
    # Documenten, ADR's, plannen en de afbeeldingen van het schermenboek. De build van de images ziet
    # docs/ niet (.dockerignore; test-zware-jobs-nodig.sh bewaakt dat). De unittests die
    # docs/context/ lezen, draaien in de job controles.
    docs/*) return 0 ;;
    # Elke andere map telt, ook voor een .md: apps/ en packages/ gaan de buildcontext van de images in.
    */*) return 1 ;;
    # Een .md in de root: README.md, CLAUDE.md.
    *.md) return 0 ;;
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
  echo "zware-jobs-nodig: $1: $2" >&2
  echo "$1"
  exit 0
}

tmp="${TMPDIR:-/tmp}"
invoer=$(mktemp "${tmp%/}/zware-jobs-nodig.XXXXXX") || antwoord ja "geen tijdelijk bestand"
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
  [ -z "$eerste" ] && ! documentatie "$regel" && eerste="$regel"
done <"$invoer"

[ "$paden" -gt 0 ] || antwoord ja "geen enkel pad"
[ -n "$eerste" ] && antwoord ja "$eerste"
antwoord nee "alle $paden paden zijn documentatie"
