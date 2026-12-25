#!/bin/bash
# Voert de specificaties via de browser en de toegankelijkheidscheck uit tegen het draaiende
# lokale cluster (ADR-0006, ADR-0021): de werkplek en het portaal (ADR-0026) zoals ze uitgerold
# worden, met nginx en de headers, https met de CA van het cluster, de NetworkPolicies en Keycloak via TLS. Met
# SCENARIOS=cluster alleen de selectie IN_HET_CLUSTER (zo draait de CI-job cluster op een pull request). De scenario's
# die alleen via de API kunnen, blijven in de omgevingstest: de API is van buiten het cluster
# niet bereikbaar. Daarna Terug na uitloggen (VS8) en een vol verslag achter het echte nginx (#258,
# dreigingsmodel verslag.md D2): alleen hier staat nginx met zijn grens van 1 MB op /api/ ervoor.
#
# De testgegevens gaan via kubectl port-forward naar postgres, met TLS en verify-full zoals de
# API. Geen testclient: de browser logt in via het formulier van Keycloak (dreigingsmodel M2). De
# tests zetten eigen wachtwoorden voor de testgebruikers; aan het eind krijgt elke testgebruiker
# een vers wachtwoord, dat op het scherm komt (niet in CI).
#
# Gebruik: na pnpm cluster:op, pnpm cluster:specificaties. Vereist pnpm install, en een regel
# "127.0.0.1 keycloak.localhost" in /etc/hosts (Node lost *.localhost niet zelf op).
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

controleer_context
ca="$STAAT/tls/ca.crt"
[ -f "$ca" ] || fout "geen CA in $STAAT/tls; eerst pnpm cluster:op"
node -e "require('dns').lookup('keycloak.localhost',(e,a)=>process.exit(!e&&a==='127.0.0.1'?0:1))" ||
  fout "keycloak.localhost wijst voor Node niet naar 127.0.0.1; zet die regel in /etc/hosts (infra/k8s/README.md)"

KEYCLOAK_ADMIN_USER=$(geheim_uit keycloak-beheer KEYCLOAK_ADMIN_USER)
KEYCLOAK_ADMIN_PASSWORD=$(geheim_uit keycloak-beheer KEYCLOAK_ADMIN_PASSWORD)
POSTGRES_ADMIN_USER=$(geheim_uit postgres-beheer POSTGRES_ADMIN_USER)
POSTGRES_ADMIN_PASSWORD=$(geheim_uit postgres-beheer POSTGRES_ADMIN_PASSWORD)
export KEYCLOAK_ADMIN_USER KEYCLOAK_ADMIN_PASSWORD POSTGRES_ADMIN_USER POSTGRES_ADMIN_PASSWORD
for gemeente in "${GEMEENTEN[@]}"; do
  variabele="APP_$(echo "$gemeente" | tr '[:lower:]' '[:upper:]')_PASSWORD"
  waarde=$(geheim_uit database-gemeenten "$variabele")
  export "$variabele=$waarde"
done

# kubectl port-forward stopt helemaal ("lost connection to pod") als postgres een verbinding met
# een reset afsluit, zoals aan het eind van een testrun; daarom op een vaste poort in een lus die
# hem opnieuw start. De lus erft set -e, dus || true.
tmp="${TMPDIR:-/tmp}"
pf_log=$(mktemp "${tmp%/}/port-forward.XXXXXX")
db_poort=$(node -e "const s=require('net').createServer().listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})")
(while :; do k -n "$NS" port-forward svc/postgres "$db_poort:5432" >>"$pf_log" 2>&1 || true; sleep 0.5; done) &
pf_pid=$!
opruimen() { # eerst de lus, dan kubectl, zodat die niet opnieuw start
  local kinderen
  kinderen=$(pgrep -P "$pf_pid" 2>/dev/null || true)
  kill "$pf_pid" 2>/dev/null || true
  [ -z "$kinderen" ] || kill $kinderen 2>/dev/null || true
  rm -f "$pf_log"
}
trap opruimen EXIT
wacht_op_postgres() { # tot de port-forward verbindingen aanneemt, hoogstens 15 seconden
  local i
  for i in $(seq 1 30); do
    node -e "require('net').connect($db_poort,'127.0.0.1').on('connect',()=>process.exit(0)).on('error',()=>process.exit(1))" 2>/dev/null && return 0
    sleep 0.5
  done
  cat "$pf_log" >&2
  fout "port-forward naar postgres"
}
wacht_op_postgres

export DB_HOST=127.0.0.1 DB_PORT="$db_poort" PGSSLMODE=verify-full NODE_EXTRA_CA_CERTS="$ca"
export KEYCLOAK_URL="$KEYCLOAK" WERKPLEK_URL="$WERKPLEK" PORTAAL_URL="$PORTAAL" DRIVER=browser
# Chromium vertrouwt precies de certificaten van werkplek, portaal en Keycloak uit dit cluster, op hun
# publieke sleutel. De sleutel van de CA werkt niet: de servers sturen de CA niet mee, en Chromium
# vergelijkt alleen de sleutels uit de keten die het krijgt.
spki() { openssl x509 -in "$1" -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64; }
VERTROUWDE_SPKI="$(spki "$STAAT/tls/werkplek.crt"),$(spki "$STAAT/tls/portaal.crt"),$(spki "$STAAT/tls/keycloak.crt")"
export VERTROUWDE_SPKI
# GEMEENTEN is hier een lijst; de tests willen hem met komma's.
gemeenten=$(IFS=,; echo "${GEMEENTEN[*]}")

pnpm --silent --filter @uitvoeringsplatform/acceptatietests exec playwright install chromium >/dev/null ||
  fout "Chromium voor de browserdriver installeren"

# Welke scenario's (ADR-0021, aanvulling 2026-12-12): alleen precies SCENARIOS=cluster beperkt de run tot de selectie
# IN_HET_CLUSTER uit tests/scenarios.ts (tests/cucumber.mjs); anders alles. Een groene run zegt welke set hij draaide
# (LES-0003), ook in de samenvatting van de job.
if [ "${SCENARIOS:-}" = cluster ]; then
  welke="de selectie IN_HET_CLUSTER (alle scenario's: wekelijks, handmatig, met het label cluster of zonder SCENARIOS)"
else
  welke="alle scenario's via de browser"
fi
[ -z "${GITHUB_STEP_SUMMARY:-}" ] || echo "Specificaties tegen het cluster: $welke." >>"$GITHUB_STEP_SUMMARY"

fouten=0
echo "== Specificaties via de browser tegen het cluster: $welke"
if env GEMEENTEN="$gemeenten" pnpm --silent --filter @uitvoeringsplatform/acceptatietests acceptatie; then
  echo "ok: acceptatietests via de browser tegen het cluster (specificaties)"
else
  echo "FOUT: acceptatietests via de browser tegen het cluster (specificaties)"; fouten=$((fouten + 1))
fi
echo "== Toegankelijkheid van de werkplek in het cluster"
wacht_op_postgres
# Alleen op laptopformaat: de omgevingstest controleert elk scherm ook op 320 pixels breed (ADR-0021, aanvulling
# 2026-12-25; scripts/ci/test-axe-formaten.mjs bewaakt dat).
if env GEMEENTEN="$gemeenten" AXE_FORMATEN=laptop pnpm --silent --filter @uitvoeringsplatform/acceptatietests toegankelijkheid; then
  echo "ok: toegankelijkheid werkplek in het cluster (axe, WCAG A en AA, laptop)"
else
  echo "FOUT: toegankelijkheid werkplek in het cluster (axe, WCAG A en AA, laptop)"; fouten=$((fouten + 1))
fi
echo "== Toegankelijkheid van het portaal in het cluster (ADR-0026)"
if env GEMEENTEN="$gemeenten" pnpm --silent --filter @uitvoeringsplatform/acceptatietests toegankelijkheid:portaal; then
  echo "ok: toegankelijkheid portaal in het cluster (axe, WCAG A en AA, telefoon en laptop)"
else
  echo "FOUT: toegankelijkheid portaal in het cluster (axe, WCAG A en AA, telefoon en laptop)"; fouten=$((fouten + 1))
fi
echo "== Terug na uitloggen in het cluster (dreigingsmodel VS8)"
wacht_op_postgres
if env GEMEENTEN="$gemeenten" pnpm --silent --filter @uitvoeringsplatform/acceptatietests terug-na-uitloggen; then
  echo "ok: terug na uitloggen in het cluster: geen persoonsgegevens (werkplek en portaal, bfcache)"
else
  echo "FOUT: terug na uitloggen in het cluster: geen persoonsgegevens (werkplek en portaal, bfcache)"; fouten=$((fouten + 1))
fi
echo "== Een vol verslag achter nginx (dreigingsmodel verslag.md D2)"
wacht_op_postgres
if env GEMEENTEN="$gemeenten" pnpm --silent --filter @uitvoeringsplatform/acceptatietests vol-verslag; then
  echo "ok: vol verslag in het cluster: opgeslagen door nginx, BFF en API"
else
  echo "FOUT: vol verslag in het cluster: opgeslagen door nginx, BFF en API"; fouten=$((fouten + 1))
fi

echo "== Verse wachtwoorden voor de testgebruikers"
beheertoken=$(keycloak_beheertoken "$KEYCLOAK_ADMIN_USER" "$KEYCLOAK_ADMIN_PASSWORD")
nieuwe_wachtwoorden
printf 'Testgebruikers (de wachtwoorden uit cluster:op gelden niet meer):\n%s' "$aanmeldgegevens"

[ "$fouten" -eq 0 ] || fout "$fouten van de 5 onderdelen mislukt"
echo "Specificaties, toegankelijkheid, Terug na uitloggen en een vol verslag tegen het cluster groen."
