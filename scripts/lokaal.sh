#!/bin/bash
# Start het hele platform lokaal met één commando: postgres en Keycloak (infra/compose), de
# migraties, synthetische demomeldingen, de API, de BFF en de werkplek in de devserver.
# Ctrl-C stopt API, BFF en werkplek; de infra blijft draaien tot `pnpm infra:down`.
#
# Maakt `.env` aan met willekeurige wachtwoorden als die nog niet bestaat. Per start krijgen
# de client werkplek (ADR-0018) en de testgebruikers een vers secret en wachtwoord via de
# Admin REST API van Keycloak; die staan alleen in het geheugen van dit proces en op het
# scherm, nooit in een bestand. Vereist Docker, jq, openssl en de poorten 3000, 3001 en 5173.
set -euo pipefail
cd "$(dirname "$0")/.."

fout() { echo "FOUT: $1" >&2; exit 1; }
stap() { echo; echo "== $1"; }

docker info >/dev/null 2>&1 || fout "Docker draait niet."
for programma in jq openssl curl node pnpm; do
  command -v "$programma" >/dev/null || fout "$programma ontbreekt."
done
for poort in 3000 3001 5173; do
  if curl -s -o /dev/null "http://localhost:$poort/"; then
    fout "poort $poort is bezet (draait er nog een API, BFF of devserver?)"
  fi
done

if [ ! -f .env ]; then
  stap ".env aanmaken met willekeurige wachtwoorden"
  while IFS= read -r regel || [ -n "$regel" ]; do
    case "$regel" in
      *_PASSWORD=*) echo "${regel%%=*}=$(openssl rand -hex 16)" ;;
      *) echo "$regel" ;;
    esac
  done <.env.example >.env
fi
set -a
# shellcheck source=/dev/null
. ./.env
set +a
: "${DB_HOST:=127.0.0.1}" "${DB_PORT:=5432}" "${GEMEENTEN:=vlietdorp,heuvelstad}"
: "${KEYCLOAK_URL:=http://127.0.0.1:8080}" "${API_AUDIENCE:=uitvoeringsplatform-api}"
export DB_HOST DB_PORT GEMEENTEN KEYCLOAK_URL API_AUDIENCE
gemeenten=$(echo "$GEMEENTEN" | tr ',' ' ')
hoofdletters() { echo "$1" | tr '[:lower:]' '[:upper:]'; }

if [ ! -d node_modules ]; then
  stap "Dependencies installeren"
  pnpm install --frozen-lockfile
fi

stap "Postgres en Keycloak starten"
pnpm --silent infra:up

stap "Migraties per gemeente"
pnpm --silent --filter @uitvoeringsplatform/api migreer

stap "Keycloak: secret van de client werkplek en wachtwoorden van de testgebruikers"
beheertoken=$(curl -sf -X POST "$KEYCLOAK_URL/realms/master/protocol/openid-connect/token" \
  -d grant_type=password -d client_id=admin-cli \
  --data-urlencode "username=$KEYCLOAK_ADMIN_USER" --data-urlencode "password=$KEYCLOAK_ADMIN_PASSWORD" |
  jq -r .access_token) || fout "aanmelden als Keycloak-beheerder"
kc() { curl -sf -H "Authorization: Bearer $beheertoken" -H 'Content-Type: application/json' "$@"; }

aanmeldgegevens=""
for gemeente in $gemeenten; do
  client=$(kc "$KEYCLOAK_URL/admin/realms/$gemeente/clients?clientId=werkplek" | jq -r '.[0].id // empty')
  [ -n "$client" ] || fout "client werkplek ontbreekt in realm $gemeente"
  secret=$(kc -X POST "$KEYCLOAK_URL/admin/realms/$gemeente/clients/$client/client-secret" | jq -r '.value // empty')
  [ -n "$secret" ] || fout "secret van de client werkplek in $gemeente"
  export "WERKPLEK_CLIENT_SECRET_$(hoofdletters "$gemeente")=$secret"

  gebruikers=$(kc "$KEYCLOAK_URL/admin/realms/$gemeente/users?briefRepresentation=true" |
    jq -r '.[] | select(.username | startswith("service-account-") | not) | "\(.username) \(.id)"')
  while read -r gebruiker id; do
    [[ "$gebruiker" =~ ^[a-z]+$ && "$id" =~ ^[0-9a-f-]{36}$ ]] || fout "onverwachte gebruiker in $gemeente: $gebruiker $id"
    wachtwoord=$(openssl rand -base64 12 | tr -d '/+=')
    kc -X PUT "$KEYCLOAK_URL/admin/realms/$gemeente/users/$id/reset-password" \
      -d "{\"type\":\"password\",\"value\":\"$wachtwoord\",\"temporary\":false}" >/dev/null ||
      fout "wachtwoord zetten voor $gebruiker in $gemeente"
    aanmeldgegevens="$aanmeldgegevens$(printf '  %-12s %-10s %s' "$gemeente" "$gebruiker" "$wachtwoord")"$'\n'
    printf -v "ID_$(hoofdletters "$gebruiker")" '%s' "$id"
  done <<<"$gebruikers"
done

# Synthetische demomeldingen, zodat de werkvoorraad niet leeg is. Een melding heeft hier alleen
# een ID, een meldingsdatum, een toewijzing en een status: geen persoonsgegevens. De
# meldingsdata liggen relatief aan vandaag, verspreid over de termijnstatussen van R-002; de
# precieze status hangt af van de verschuiving uit R-001. Elke start zet ze terug in hun
# begintoestand. Geschreven als beheerrol, buiten de API om, net als de database-driver van
# de acceptatietests; daarom zonder audit.
demomelding() { # id, dagen geleden, ID van de consulent (gecontroleerd hierboven) of leeg, status
  local toewijzing="null"
  [ -n "$3" ] && toewijzing="'$3'"
  echo "('$1', current_date - $2, $toewijzing, '$4')"
}
laad_demomeldingen() { # gemeente, regels uit demomelding
  local waarden
  waarden=$(printf '%s,\n' "${@:2}" | sed '$ s/,$//')
  docker compose -f infra/compose/docker-compose.yml --env-file .env exec -T postgres \
    psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_ADMIN_USER" -d "gemeente_$1" -c "
      insert into melding (id, meldingsdatum, toegewezen_aan, status) values
      $waarden
      on conflict (id) do update set meldingsdatum = excluded.meldingsdatum,
        toegewezen_aan = excluded.toegewezen_aan, status = excluded.status"
}

stap "Synthetische demomeldingen"
for gemeente in $gemeenten; do
  case "$gemeente" in
    vlietdorp)
      laad_demomeldingen vlietdorp \
        "$(demomelding DEMO-VD-001 2 "${ID_FATIMA:-}" nieuw)" \
        "$(demomelding DEMO-VD-002 12 "${ID_FATIMA:-}" 'in behandeling')" \
        "$(demomelding DEMO-VD-003 25 "${ID_FATIMA:-}" nieuw)" \
        "$(demomelding DEMO-VD-004 33 "${ID_FATIMA:-}" nieuw)" \
        "$(demomelding DEMO-VD-005 41 "${ID_FATIMA:-}" nieuw)" \
        "$(demomelding DEMO-VD-006 50 "${ID_FATIMA:-}" 'in behandeling')" \
        "$(demomelding DEMO-VD-007 10 "${ID_DAAN:-}" nieuw)" \
        "$(demomelding DEMO-VD-008 38 "${ID_DAAN:-}" nieuw)" \
        "$(demomelding DEMO-VD-009 5 '' nieuw)"
      echo "ok: vlietdorp (fatima 6, daan 2, niet toegewezen 1)" ;;
    heuvelstad)
      laad_demomeldingen heuvelstad \
        "$(demomelding DEMO-HS-001 7 "${ID_IRIS:-}" nieuw)" \
        "$(demomelding DEMO-HS-002 30 "${ID_IRIS:-}" nieuw)" \
        "$(demomelding DEMO-HS-003 40 "${ID_IRIS:-}" 'in behandeling')" \
        "$(demomelding DEMO-HS-004 46 "${ID_IRIS:-}" nieuw)"
      echo "ok: heuvelstad (iris 4)" ;;
    *) echo "geen demomeldingen voor $gemeente" ;;
  esac
done

stap "API en BFF bouwen"
pnpm --silent --filter @uitvoeringsplatform/api build
pnpm --silent --filter @uitvoeringsplatform/bff build

logs=$(mktemp -d)
pids=""
stoppen() {
  trap - EXIT INT TERM
  echo; echo "API, BFF en werkplek stoppen. De infra draait door; weggooien met: pnpm infra:down"
  # shellcheck disable=SC2086
  [ -n "$pids" ] && kill $pids >/dev/null 2>&1
  wait 2>/dev/null
  exit 0
}
trap stoppen EXIT INT TERM
wacht_op() { # naam, url, logbestand
  curl -s -o /dev/null --retry 30 --retry-connrefused --retry-delay 1 "$2" ||
    { tail -20 "$3"; fout "$1 start niet"; }
  echo "ok: $1 op $2"
}

stap "API, BFF en werkplek starten (logs in $logs)"
HOST=127.0.0.1 PORT=3000 node apps/api/dist/main.js >"$logs/api.log" 2>&1 &
pids="$pids $!"
wacht_op API http://127.0.0.1:3000/health "$logs/api.log"
HOST=127.0.0.1 BFF_PORT=3001 API_URL=http://127.0.0.1:3000 WERKPLEK_URL=http://localhost:5173 \
  node apps/bff/dist/main.js >"$logs/bff.log" 2>&1 &
pids="$pids $!"
wacht_op BFF http://127.0.0.1:3001/health "$logs/bff.log"
(cd apps/werkplek && BFF_PORT=3001 exec node node_modules/vite/bin/vite.js --logLevel warn) >"$logs/werkplek.log" 2>&1 &
pids="$pids $!"
wacht_op werkplek http://localhost:5173/ "$logs/werkplek.log"

cat <<EOT

Alles draait. Open http://localhost:5173 en kies een gemeente.

Testgebruikers (wachtwoorden gelden tot de volgende start):
$aanmeldgegevens
Ctrl-C stopt API, BFF en werkplek.
EOT
wait
