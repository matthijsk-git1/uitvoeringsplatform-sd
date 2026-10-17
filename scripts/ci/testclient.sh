#!/bin/bash
# Zet de testclient (wachtwoordgrant, alleen voor tests; ADR-0014) in elke realm van een
# draaiende Keycloak, via de Admin REST API. De client staat bewust niet in de realm-export, zodat
# hij nooit meegaat naar een andere omgeving (dreigingsmodel M2). Idempotent: bestaat hij al,
# dan blijft hij staan.
#
# Gebruik: KEYCLOAK_URL, KEYCLOAK_ADMIN_USER, KEYCLOAK_ADMIN_PASSWORD en GEMEENTEN in de omgeving;
# de omgevingstest roept dit aan, en lokaal na `pnpm infra:up` voor de integratietests.
set -euo pipefail
cd "$(dirname "$0")/../.."

for variabele in KEYCLOAK_URL KEYCLOAK_ADMIN_USER KEYCLOAK_ADMIN_PASSWORD GEMEENTEN; do
  [ -n "${!variabele:-}" ] || { echo "FOUT: $variabele ontbreekt" >&2; exit 1; }
done

beheertoken=$(curl -sf -X POST "$KEYCLOAK_URL/realms/master/protocol/openid-connect/token" \
  -d grant_type=password -d client_id=admin-cli \
  --data-urlencode "username=$KEYCLOAK_ADMIN_USER" --data-urlencode "password=$KEYCLOAK_ADMIN_PASSWORD" |
  jq -r .access_token)
[ -n "$beheertoken" ] && [ "$beheertoken" != null ] || { echo "FOUT: aanmelden als Keycloak-beheerder" >&2; exit 1; }

IFS=',' read -ra gemeenten <<<"$GEMEENTEN"
for gemeente in "${gemeenten[@]}"; do
  gemeente=$(echo "$gemeente" | tr -d '[:space:]')
  [[ "$gemeente" =~ ^[a-z][a-z0-9_]*$ ]] || { echo "FOUT: ongeldige gemeente: $gemeente" >&2; exit 1; }
  bestaand=$(curl -sf -H "Authorization: Bearer $beheertoken" \
    "$KEYCLOAK_URL/admin/realms/$gemeente/clients?clientId=testclient" | jq 'length')
  if [ "$bestaand" -gt 0 ]; then
    echo "testclient bestaat al in $gemeente"
    continue
  fi
  status=$(curl -s -o /dev/null -w '%{http_code}' -X POST \
    -H "Authorization: Bearer $beheertoken" -H 'Content-Type: application/json' \
    --data @scripts/ci/keycloak/testclient.json "$KEYCLOAK_URL/admin/realms/$gemeente/clients")
  [ "$status" = 201 ] || { echo "FOUT: testclient aanmaken in $gemeente: HTTP $status" >&2; exit 1; }
  echo "testclient aangemaakt in $gemeente"
done
