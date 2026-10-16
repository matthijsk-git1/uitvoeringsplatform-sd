#!/bin/bash
# Start de lokale omgeving (infra/compose) met wegwerpwachtwoorden en controleert dat die werkt:
# postgres en Keycloak gezond, een database per gemeente, en geen toegang van de ene gemeente
# tot de database van de andere (ADR-0003). Daarna de migraties en de integratietests van de
# API tegen deze omgeving (ADR-0012). Ruimt altijd op. Vereist Docker en `pnpm install`.
set -uo pipefail
cd "$(dirname "$0")/../.."

if ! docker info >/dev/null 2>&1; then
  echo "FOUT: Docker draait niet; deze controle heeft Docker nodig."
  exit 1
fi

project="sd-omgeving-$$"
envbestand=$(mktemp)
wachtwoord() { openssl rand -hex 16; }
cat >"$envbestand" <<EOT
POSTGRES_ADMIN_USER=beheerder
POSTGRES_ADMIN_PASSWORD=$(wachtwoord)
APP_VLIETDORP_PASSWORD=$(wachtwoord)
APP_HEUVELSTAD_PASSWORD=$(wachtwoord)
KEYCLOAK_ADMIN_USER=admin
KEYCLOAK_ADMIN_PASSWORD=$(wachtwoord)
EOT

dc() {
  docker compose -p "$project" --env-file "$envbestand" \
    -f infra/compose/docker-compose.yml -f scripts/ci/omgeving-test.override.yml "$@"
}
api_pid=""
opruimen() {
  [ -n "$api_pid" ] && kill "$api_pid" >/dev/null 2>&1
  dc down -v --remove-orphans >/dev/null 2>&1
  rm -f "$envbestand"
}
trap opruimen EXIT

# psql in de postgres-container; $1 is de SQL, $2 optioneel "gebruiker database".
psql_beheer() { dc exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" -d beheer -Atc \"$1\""; }
psql_als() { # rol, wachtwoordvariabele, database
  dc exec -T postgres sh -c "PGPASSWORD=\"\$$2\" psql -h 127.0.0.1 -U $1 -d $3 -Atc 'select current_database()'" 2>&1
}

fout=0
ok() { echo "ok: $1"; }
nok() { echo "FOUT: $1"; fout=1; }

echo "Omgeving starten (project $project)..."
if ! dc up -d --wait --wait-timeout 300 --quiet-pull; then
  echo "FOUT: de omgeving werd niet gezond"
  dc ps
  dc logs --tail 40
  exit 1
fi

for dienst in postgres keycloak; do
  status=$(dc ps --format '{{.Health}}' "$dienst")
  if [ "$status" = "healthy" ]; then ok "$dienst is gezond"; else nok "$dienst is gezond (status: $status)"; fi
done

databases=$(psql_beheer "select string_agg(datname, ',' order by datname) from pg_database where datname like 'gemeente_%'")
if [ "$databases" = "gemeente_heuvelstad,gemeente_vlietdorp" ]; then
  ok "een database per gemeente"
else
  nok "een database per gemeente (gevonden: $databases)"
fi

for gemeente in vlietdorp heuvelstad; do
  variabele="APP_$(echo "$gemeente" | tr '[:lower:]' '[:upper:]')_PASSWORD"
  uitkomst=$(psql_als "app_$gemeente" "$variabele" "gemeente_$gemeente")
  if [ "$uitkomst" = "gemeente_$gemeente" ]; then ok "app_$gemeente kan bij de eigen database"; else nok "app_$gemeente kan bij de eigen database ($uitkomst)"; fi
done

for paar in "vlietdorp heuvelstad" "heuvelstad vlietdorp"; do
  set -- $paar
  variabele="APP_$(echo "$1" | tr '[:lower:]' '[:upper:]')_PASSWORD"
  uitkomst=$(psql_als "app_$1" "$variabele" "gemeente_$2")
  # Geweigerd om de juiste reden: ontbrekend CONNECT-recht, niet een verkeerd wachtwoord.
  if echo "$uitkomst" | grep -q "does not have CONNECT privilege"; then
    ok "app_$1 wordt geweigerd bij gemeente_$2"
  else
    nok "app_$1 wordt geweigerd bij gemeente_$2 ($uitkomst)"
  fi
  uitkomst=$(psql_als "app_$1" "$variabele" "beheer")
  if echo "$uitkomst" | grep -q "does not have CONNECT privilege"; then
    ok "app_$1 wordt geweigerd bij de beheerdatabase"
  else
    nok "app_$1 wordt geweigerd bij de beheerdatabase ($uitkomst)"
  fi
done

# Migraties en integratietests van de API, via de willekeurige host-poort uit de override.
poort=$(dc port postgres 5432 | sed 's/.*://')
set -a
# shellcheck source=/dev/null
. "$envbestand"
set +a
export DB_HOST=127.0.0.1 DB_PORT="$poort" GEMEENTEN=vlietdorp,heuvelstad
kc_poort=$(dc port keycloak 8080 | sed 's/.*://')
export KEYCLOAK_URL="http://127.0.0.1:$kc_poort" API_AUDIENCE=uitvoeringsplatform-api

if pnpm --silent --filter @uitvoeringsplatform/api migreer; then ok "migraties in elke gemeente"; else nok "migraties in elke gemeente"; fi
if pnpm --silent --filter @uitvoeringsplatform/api test:integratie; then ok "integratietests API"; else nok "integratietests API"; fi

# Acceptatietests: de goedgekeurde specificaties tegen de gebouwde API (ADR-0016).
api_poort=$(node -e "const s=require('net').createServer().listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})")
if pnpm --silent --filter @uitvoeringsplatform/api build; then
  HOST=127.0.0.1 PORT="$api_poort" node apps/api/dist/main.js >"$envbestand.api.log" 2>&1 &
  api_pid=$!
  if curl -s -o /dev/null --retry 30 --retry-connrefused --retry-delay 1 "http://127.0.0.1:$api_poort/health"; then
    export API_URL="http://127.0.0.1:$api_poort"
    if pnpm --silent --filter @uitvoeringsplatform/acceptatietests acceptatie; then
      ok "acceptatietests (specificaties)"
    else
      nok "acceptatietests (specificaties)"
    fi
  else
    nok "API start voor de acceptatietests"
    tail -20 "$envbestand.api.log"
  fi
  rm -f "$envbestand.api.log"
else
  nok "API bouwen voor de acceptatietests"
fi

exit $fout
