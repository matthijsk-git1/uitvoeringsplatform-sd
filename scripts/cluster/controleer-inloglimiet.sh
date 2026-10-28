#!/bin/bash
# Controleert in een draaiend lokaal cluster dat de inloglimiet van elke BFF (werkplek en portaal,
# ADR-0026; dreigingsmodel D1) telt per afzender zoals nginx die ziet, en niet volgens wat de
# afzender in X-Forwarded-For zet:
#   - van buiten, met elke keer een ander vervalst adres: na hoogstens 42 pogingen 429. De limiet is 20
#     per minuut, in een vast venster dat begint bij de eerste poging. Logde iemand vlak hiervoor al
#     in (cluster:specificaties), dan loopt dat venster misschien af tijdens deze pogingen en begint
#     de telling opnieuw; binnen 21 pogingen daarna volgt dan alsnog 429. Telt de BFF het vervalste
#     adres, dan heeft elke poging een eigen teller en komt er nooit 429;
#   - daarna een poging van een ander adres achter nginx (127.0.0.1, in de pod van de app):
#     die heeft een eigen teller, dus 302. Telt de BFF niet wat nginx doorgeeft, dan 429.
# Van buiten komt al het verkeer van één adres; een eigen teller per echte client is hier niet te
# zien, alleen dat nginx de afzender doorgeeft en dat een vervalst adres niet telt.
# Gebruikt de inloglimiet van deze minuut op, voor werkplek en portaal: daarna een minuut niet
# inloggen van buiten.
# Gebruik: bash scripts/cluster/controleer-inloglimiet.sh   (na pnpm cluster:op)
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

controleer_context
fouten=0
ok() { echo "ok: $1"; }
nok() { echo "FOUT: $1"; fouten=$((fouten + 1)); }

inloglimiet() { # naam en URL van de app; de deployment van nginx heet als de app
  echo "== Inloglimiet van de BFF van $1 achter nginx"
  local poging status binnen
  for poging in $(seq 1 42); do
    status=$(curl -sS -o /dev/null -w '%{http_code}' --cacert "$STAAT/tls/ca.crt" --connect-timeout 5 --max-time 10 \
      -H "X-Forwarded-For: 198.51.100.$poging" "$2/auth/inloggen/vlietdorp")
    [ "$status" != 429 ] || break
  done
  if [ "$status" = 429 ]; then
    ok "$1: een vervalste X-Forwarded-For geeft geen eigen teller (429 na $poging pogingen)"
  else
    nok "$1: na $poging pogingen met een vervalste X-Forwarded-For nog geen 429 (laatste: $status)"
  fi

  # busybox wget volgt de redirect naar Keycloak; die verbinding houdt de NetworkPolicy tegen, maar
  # de eerste statusregel is dan al binnen.
  binnen=$(k -n "$NS" exec "deploy/$1" -c "$1" -- \
    wget -S -T 5 -O /dev/null --no-check-certificate https://127.0.0.1:8443/auth/inloggen/vlietdorp 2>&1 |
    grep -m1 -o 'HTTP/[0-9.]* [0-9]*' | awk '{print $2}' || true)
  if [ "$binnen" = 302 ]; then
    ok "$1: een ander adres achter nginx heeft een eigen teller (302)"
  else
    nok "$1: een ander adres achter nginx kreeg ${binnen:-geen antwoord}, verwacht 302 (telt de BFF X-Forwarded-For van nginx?)"
  fi
}
# Elke BFF heeft een eigen teller: het portaal na de werkplek kost geen extra minuut (ADR-0026).
inloglimiet werkplek "$WERKPLEK"
inloglimiet portaal "$PORTAAL"

echo
if [ "$fouten" -gt 0 ]; then echo "$fouten controle(s) mislukt."; exit 1; fi
echo "Inloglimiet achter nginx groen."
