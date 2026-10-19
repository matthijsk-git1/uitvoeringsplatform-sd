#!/bin/bash
# Controleert in een draaiend lokaal cluster dat de inloglimiet van de BFF (dreigingsmodel D1)
# telt per afzender zoals nginx die ziet, en niet volgens wat de afzender in X-Forwarded-For zet:
#   - van buiten, met elke keer een ander vervalst adres: na hoogstens 21 pogingen 429 (de
#     limiet is 20 per minuut);
#   - daarna een poging van een ander adres achter nginx (127.0.0.1, in de pod van de werkplek):
#     die heeft een eigen teller, dus 302. Telt de BFF niet wat nginx doorgeeft, dan 429.
# Van buiten komt al het verkeer van één adres; een eigen teller per echte client is hier niet te
# zien, alleen dat nginx de afzender doorgeeft en dat een vervalst adres niet telt.
# Gebruikt de inloglimiet van deze minuut op: daarna een minuut niet inloggen van buiten.
# Gebruik: bash scripts/cluster/controleer-inloglimiet.sh   (na pnpm cluster:op)
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

controleer_context
fouten=0
ok() { echo "ok: $1"; }
nok() { echo "FOUT: $1"; fouten=$((fouten + 1)); }

echo "== Inloglimiet van de BFF achter nginx"
for poging in $(seq 1 21); do
  status=$(curl -sS -o /dev/null -w '%{http_code}' --cacert "$STAAT/tls/ca.crt" --connect-timeout 5 --max-time 10 \
    -H "X-Forwarded-For: 198.51.100.$poging" "$WERKPLEK/auth/inloggen/vlietdorp")
  [ "$status" != 429 ] || break
done
if [ "$status" = 429 ]; then
  ok "een vervalste X-Forwarded-For geeft geen eigen teller (429 na $poging pogingen)"
else
  nok "na $poging pogingen met een vervalste X-Forwarded-For nog geen 429 (laatste: $status)"
fi

# busybox wget volgt de redirect naar Keycloak; die verbinding houdt de NetworkPolicy tegen, maar
# de eerste statusregel is dan al binnen.
binnen=$(k -n "$NS" exec deploy/werkplek -c werkplek -- \
  wget -S -T 5 -O /dev/null --no-check-certificate https://127.0.0.1:8443/auth/inloggen/vlietdorp 2>&1 |
  grep -m1 -o 'HTTP/[0-9.]* [0-9]*' | awk '{print $2}' || true)
if [ "$binnen" = 302 ]; then
  ok "een ander adres achter nginx heeft een eigen teller (302)"
else
  nok "een ander adres achter nginx kreeg ${binnen:-geen antwoord}, verwacht 302 (telt de BFF X-Forwarded-For van nginx?)"
fi

echo
if [ "$fouten" -gt 0 ]; then echo "$fouten controle(s) mislukt."; exit 1; fi
echo "Inloglimiet achter nginx groen."
