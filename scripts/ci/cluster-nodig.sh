#!/bin/bash
# Zegt of de CI-job cluster moet draaien voor een set gewijzigde paden (ADR-0021, aanvulling
# 2026-11-12). Leest paden van stdin, één per regel, zoals `git diff --name-only`. Schrijft precies
# `ja` of `nee` op stdout; de reden gaat naar stderr. Exitcode altijd 0.
#
# `ja` als minstens één pad onder een patroon hieronder valt. Bij twijfel ook `ja`: lege invoer,
# een regel die geen gewoon pad is, of een leesfout. Liever een keer te veel draaien dan een fout
# missen die alleen het cluster vindt (LES-0003). Getest in scripts/ci/test-cluster-nodig.sh.
set -uo pipefail

# Wat alleen de job cluster echt uitvoert. In `case` matcht `*` ook een `/`, dus `infra/*` is alles
# onder infra/, hoe diep ook.
relevant() { # pad
  case "$1" in
    # k8s, images en het nginx-template, keycloak, compose: wat het cluster opbouwt.
    infra/*) return 0 ;;
    # De scripts die het cluster opbouwen, controleren, herstellen en weggooien.
    scripts/cluster/*) return 0 ;;
    # cluster.sh, cluster-tools.sh en dit script zelf.
    scripts/ci/cluster*.sh) return 0 ;;
    # Proxy en inloglimiet achter nginx (LES-0008); alleen het cluster zet de BFF achter nginx.
    apps/bff/*) return 0 ;;
    # Migraties: herstel en de hersteloefening zetten een database met dit schema terug.
    apps/api/src/database/migraties/*) return 0 ;;
    # Pools en TLS naar postgres; alleen het cluster spreekt postgres met TLS.
    apps/api/src/gemeente/*) return 0 ;;
    # Adapter van de objectopslag; alleen het cluster spreekt https met de objectopslag.
    apps/api/src/objectopslag/*) return 0 ;;
    # Adapter van SMTP; alleen het cluster spreekt SMTP met TLS met Mailpit.
    apps/api/src/kennisgeving/adapters/smtp/*) return 0 ;;
    # De kennisgever draait in het cluster als eigen Deployment.
    apps/api/src/kennisgever/*) return 0 ;;
    # De ketenverzender ook (ADR-0038).
    apps/api/src/ketenverzender/*) return 0 ;;
    # Het betaalproces en het nagebootste financiële systeem ook (ADR-0049).
    apps/api/src/betaler/*) return 0 ;;
    apps/api/src/financieel-nagebootst/*) return 0 ;;
    # Het startpunt van de API: luisteradres, poort en wat er bij de start gebeurt.
    apps/api/src/main.ts) return 0 ;;
    # Een npm-bump verandert wat BFF en API draaien (express, openid-client, nodemailer).
    pnpm-lock.yaml) return 0 ;;
    # De workflow zelf: ook wanneer en hoe de job cluster draait.
    .github/workflows/*) return 0 ;;
    # De drivers, stappen en de DSL van pnpm cluster:specificaties: dezelfde specificaties via de browser
    # achter het echte nginx (spoor 2, stap 4 van plan-vervolg-in-sporen.md). Ook de databasedriver: in het
    # cluster via kubectl port-forward, met TLS en verify-full, en idleTimeoutMillis 0 om de port-forward niet
    # te laten vallen (#297).
    tests/drivers/*) return 0 ;;
    tests/stappen/*) return 0 ;;
    tests/dsl/*) return 0 ;;
    # Welke scenario's het cluster draait: de lijsten, waaronder de selectie IN_HET_CLUSTER, en de keuze in Cucumber
    # (ADR-0021, aanvulling 2026-12-12).
    tests/scenarios.ts | tests/cucumber.mjs) return 0 ;;
    # axe tegen werkplek en portaal, en Terug na uitloggen: pnpm cluster:specificaties draait ze achter het
    # echte nginx (#259, VS8).
    tests/toegankelijkheid/*) return 0 ;;
    tests/veiligheid/*) return 0 ;;
  esac
  return 1
}

# Een regel die geen gewoon, relatief pad in de repository is. Git zet een pad met vreemde tekens
# tussen aanhalingstekens; ook dat is twijfel.
kapot() { # regel
  local r="$1"
  case "$r" in
    *[[:cntrl:]]*) return 0 ;;             # stuurteken (ook tab en carriage return)
    /*) return 0 ;;                         # absoluut pad
    \"*) return 0 ;;                        # door git gequote
    [[:space:]]* | *[[:space:]]) return 0 ;; # spatie aan het begin of eind
    */) return 0 ;;                         # eindigt op een map
    *//*) return 0 ;;                       # lege padcomponent
    . | ./* | */. | */./*) return 0 ;;      # component .
    .. | ../* | */.. | */../*) return 0 ;;  # component ..
  esac
  return 1
}

antwoord() { # ja|nee, reden
  echo "cluster-nodig: $1: $2" >&2
  echo "$1"
  exit 0
}

tmp="${TMPDIR:-/tmp}"
invoer=$(mktemp "${tmp%/}/cluster-nodig.XXXXXX") || antwoord ja "geen tijdelijk bestand"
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
antwoord nee "geen van de $paden paden raakt het cluster"
