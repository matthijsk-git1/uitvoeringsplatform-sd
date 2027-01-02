#!/bin/bash
# Start de lokale omgeving (infra/compose) met wegwerpwachtwoorden en controleert dat die werkt:
# postgres, Keycloak, de objectopslag en Mailpit gezond, een database per gemeente, en geen toegang
# van de ene gemeente tot de database van de andere (ADR-0003). Daarna de migraties en de
# integratietests van de API tegen deze omgeving (ADR-0012), het herstel uit een oudere back-up (LES-0014), de clients werkplek en portaal met een
# wegwerpsecret, de integratietests en een startcontrole van de BFF (ADR-0018, ADR-0026), een
# startcontrole van de kennisgever (ADR-0031) en dezelfde specificaties via de werkplek in Chromium
# (ADR-0006), met het betaalproces ernaast (ADR-0049), met axe op de werkplek en het portaal (ADR-0026) en Terug na uitloggen (VS8). Ruimt altijd op. Vereist Docker, jq,
# `pnpm install` en de poorten 5173 en 5174 vrij.
#
# OMGEVING_DEEL kiest wat er draait (ADR-0021, aanvulling 2026-12-21). Zonder, of met `alles`: alles, zoals
# `pnpm controle:omgeving`. In CI twee jobs, elk met een eigen omgeving:
#   `basis`   (job omgeving): alles behalve de specificaties via de browser;
#   `browser` (job omgeving-browser): de omgeving opzetten en alleen de specificaties via de browser.
# Samen draaien de twee precies wat `alles` draait; het opzetten (compose, de scheiding, de secrets, migreren, bouwen en
# starten) doen ze allebei. Niet tegelijk in één omgeving: de testgebruikers en de inloglimiet van de BFF zijn gedeeld
# (LES-0011, LES-0016). Een andere waarde faalt, vóór er iets start: een deel dat ongemerkt niets draait, telt als
# geslaagd (LES-0003).
# In GitHub Actions komt bovenaan de samenvatting van de job elke controle (ok of FOUT), per
# onderdeel; de tabellen van Vitest staan eronder, met een kop.
set -uo pipefail
cd "$(dirname "$0")/../.."

. scripts/ci/samenvatting.sh
fout=0
deel=""
ok() { echo "ok: $1"; samenvatting_regel "✅" "$deel" "$1"; }
nok() { echo "FOUT: $1"; samenvatting_regel "❌" "$deel" "$1"; fout=1; }
omgeving_deel="${OMGEVING_DEEL:-alles}"
case "$omgeving_deel" in
  alles) deel_titel="Omgevingstest" deel_uitleg="" ;;
  basis)
    deel_titel="Omgevingstest (zonder de specificaties via de browser)"
    deel_uitleg=" De specificaties via de browser draaien in de job \`omgeving-browser\`."
    ;;
  browser)
    deel_titel="Omgevingstest (alleen de specificaties via de browser)"
    deel_uitleg=" De integratietests, het herstel, de specificaties via de API, axe en Terug na uitloggen draaien in de job \`omgeving\`."
    ;;
  *)
    echo "FOUT: OMGEVING_DEEL is \"$omgeving_deel\"; verwacht alles, basis of browser." >&2
    exit 2
    ;;
esac
# Wat alleen in `basis` (en `alles`) draait, en wat alleen in `browser` (en `alles`).
in_basis() { [ "$omgeving_deel" != browser ]; }
in_browser() { [ "$omgeving_deel" != basis ]; }
overzicht() { # uitkomst
  local toelichting="Elke regel is een controle uit \`scripts/ci/test-omgeving.sh\`, in $(samenvatting_duur "$SECONDS").$deel_uitleg"
  [ "$1" -eq 0 ] || toelichting="De regels met ❌ faalden. Na een fout draait de rest door waar dat kan; ontbreekt een regel, dan kwam het script er niet aan toe. Zie de log van de stap \"Lokale omgeving starten en controleren\"."
  samenvatting_schrijven "$deel_titel" "$1" "$toelichting" "" "Onderdeel" "Controle"
}
trap 'overzicht $?' EXIT

deel="Omgeving"
if ! docker info >/dev/null 2>&1; then
  nok "Docker draait"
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
KENNISGEVER_VLIETDORP_PASSWORD=$(wachtwoord)
KENNISGEVER_HEUVELSTAD_PASSWORD=$(wachtwoord)
TEAMBEHEER_VLIETDORP_PASSWORD=$(wachtwoord)
TEAMBEHEER_HEUVELSTAD_PASSWORD=$(wachtwoord)
KETENVERZENDER_VLIETDORP_PASSWORD=$(wachtwoord)
KETENVERZENDER_HEUVELSTAD_PASSWORD=$(wachtwoord)
VERNIETIGER_VLIETDORP_PASSWORD=$(wachtwoord)
VERNIETIGER_HEUVELSTAD_PASSWORD=$(wachtwoord)
INKOMEN_VLIETDORP_PASSWORD=$(wachtwoord)
INKOMEN_HEUVELSTAD_PASSWORD=$(wachtwoord)
BETALER_VLIETDORP_PASSWORD=$(wachtwoord)
BETALER_HEUVELSTAD_PASSWORD=$(wachtwoord)
FINANCIEEL_SYSTEEM=nagebootst
FINANCIEEL_NAGEBOOTST_PASSWORD=$(wachtwoord)
KEYCLOAK_ADMIN_USER=admin
KEYCLOAK_ADMIN_PASSWORD=$(wachtwoord)
OBJECTOPSLAG_BEHEER_PASSWORD=$(wachtwoord)
OBJECTOPSLAG_REGISTER_PASSWORD=$(wachtwoord)
OBJECTOPSLAG_APP_VLIETDORP_PASSWORD=$(wachtwoord)
OBJECTOPSLAG_APP_HEUVELSTAD_PASSWORD=$(wachtwoord)
OBJECTOPSLAG_INKOMEN_VLIETDORP_PASSWORD=$(wachtwoord)
OBJECTOPSLAG_INKOMEN_HEUVELSTAD_PASSWORD=$(wachtwoord)
GEZAGSBRON=nagebootst
KINDSLEUTEL_GEHEIM=$(wachtwoord)
EOT

dc() {
  docker compose -p "$project" --env-file "$envbestand" \
    -f infra/compose/docker-compose.yml -f scripts/ci/omgeving-test.override.yml "$@"
}
api_pid=""
bff_pid=""
werkplek_pid=""
portaal_bff_pid=""
portaal_pid=""
kennisgever_pid=""
verzender_pid=""
financieel_pid=""
betaler_pid=""
# De ketenverzender naast de specificaties (ADR-0038; zoals de kennisgever): de scenario's van
# toewijzing-naar-aanbieder.feature wachten op wat hij schrijft. Elke seconde een ronde en na een transportfout na een
# seconde opnieuw, zodat een stap binnen zijn time-out klaar is (LES-0016). Ook naast de browserrun: twee scenario's
# lopen daar. Daarna: geen BSN in zijn log.
verzender_naast_starten() { # naam van de run
  verzender_log="$envbestand.ketenverzender-$1.log"
  KETENVERZENDER_INTERVAL_SECONDEN=1 KETENVERZENDER_OPNIEUW_NA_SECONDEN=1 \
    node apps/api/dist/ketenverzender/main.js >"$verzender_log" 2>&1 &
  verzender_pid=$!
}
verzender_naast_stoppen() { # omschrijving van de run
  [ -n "$verzender_pid" ] || return 0
  kill "$verzender_pid" >/dev/null 2>&1
  wait "$verzender_pid" 2>/dev/null
  verzender_pid=
  if grep -Eq "(^|[^0-9a-f-])[0-9]{9}([^0-9a-f-]|$)" "$verzender_log"; then
    nok "geen BSN in de log van de ketenverzender naast de specificaties ($1)"
  else
    ok "geen BSN in de log van de ketenverzender naast de specificaties ($1)"
  fi
  if grep -Eq "ronde mislukt|verwerken mislukt" "$verzender_log"; then
    nok "geen mislukte ronde van de ketenverzender naast de specificaties ($1)"
    tail -5 "$verzender_log"
  else
    ok "geen mislukte ronde van de ketenverzender naast de specificaties ($1)"
  fi
  rm -f "$verzender_log"
}
vrije_poort() { node -e "const s=require('net').createServer().listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})"; }

# Het betaalproces en het nagebootste financiële systeem naast de specificaties (ADR-0049): de scenario's van
# bijzondere-bijstand-toekennen.feature wachten tot een vrijgegeven betaling is uitgevoerd. Elke seconde een ronde, en het
# systeem voert een opdracht na een seconde uit, zodat een stap binnen zijn time-out klaar is (LES-0016). Ook naast de
# browserrun. Er gaat geen geld ergens heen. Daarna: geen BSN of rekeningnummer in de logs, geen mislukte ronde en geen
# mislukte betaling. Opdrachten van vóór de start tellen daarbij niet: de integratietests laten er achter in een stand die
# het nagebootste systeem niet kent, en dan hoort het betaalproces te weigeren.
betaler_naast_starten() { # naam van de run
  local poort_systeem gemeente
  poort_systeem=$(vrije_poort)
  eerdere_betalingen="$envbestand.betalingen-$1"
  for gemeente in vlietdorp heuvelstad; do
    dc exec -T postgres sh -c "psql -v ON_ERROR_STOP=1 -U \"\$POSTGRES_USER\" -d gemeente_$gemeente -Atc 'select kenmerk from betaalopdracht'" </dev/null ||
      nok "de betaalopdrachten van vóór de specificaties lezen in $gemeente ($1)" >&2
  done >"$eerdere_betalingen"
  betaler_log="$envbestand.betaler-$1.log"
  financieel_log="$envbestand.financieel-$1.log"
  node apps/api/dist/financieel-nagebootst/inrichten-cli.js >/dev/null || {
    nok "database van het nagebootste financiële systeem ingericht, naast de specificaties ($1)"
    return
  }
  FINANCIEEL_NAGEBOOTST_PORT="$poort_systeem" FINANCIEEL_NAGEBOOTST_UITVOEREN_NA_SECONDEN=1 \
    node apps/api/dist/financieel-nagebootst/main.js >"$financieel_log" 2>&1 &
  financieel_pid=$!
  if ! curl -s -f -o /dev/null --max-time 5 --retry 30 --retry-connrefused --retry-delay 1 "http://127.0.0.1:$poort_systeem/health"; then
    nok "het nagebootste financiële systeem antwoordt, naast de specificaties ($1)"
    tail -20 "$financieel_log"
  fi
  FINANCIEEL_SYSTEEM_URL="http://127.0.0.1:$poort_systeem" BETALER_INTERVAL_SECONDEN=1 BETALER_NAVRAAG_NA_SECONDEN=1 \
    node apps/api/dist/betaler/main.js >"$betaler_log" 2>&1 &
  betaler_pid=$!
}
betaler_naast_stoppen() { # omschrijving van de run
  # Het betaalproces eerst: anders mislukt zijn laatste ronde op een systeem dat er niet meer is.
  if [ -n "$betaler_pid" ]; then
    kill "$betaler_pid" >/dev/null 2>&1
    wait "$betaler_pid" 2>/dev/null
    betaler_pid=
    if grep -E "ronde mislukt|betaling [^ ]+ mislukt" "$betaler_log" | grep -vFf "$eerdere_betalingen" >"$betaler_log.mislukt"; then
      nok "geen mislukte ronde of betaling van het betaalproces naast de specificaties ($1)"
      tail -5 "$betaler_log.mislukt"
    else
      ok "geen mislukte ronde of betaling van het betaalproces naast de specificaties ($1)"
    fi
  fi
  if [ -n "$financieel_pid" ]; then
    kill "$financieel_pid" >/dev/null 2>&1
    wait "$financieel_pid" 2>/dev/null
    financieel_pid=
  fi
  if cat "$betaler_log" "$financieel_log" 2>/dev/null | grep -Eq "(^|[^0-9a-f-])[0-9]{9}([^0-9a-f-]|$)|[A-Z]{2}[0-9]{2}[A-Z]{4}[0-9]"; then
    nok "geen BSN of rekeningnummer in de logs van de betaling naast de specificaties ($1)"
  else
    ok "geen BSN of rekeningnummer in de logs van de betaling naast de specificaties ($1)"
  fi
  rm -f "$betaler_log" "$betaler_log.mislukt" "$financieel_log" "$eerdere_betalingen"
}
opruimen() {
  [ -n "$api_pid" ] && kill "$api_pid" >/dev/null 2>&1
  [ -n "$verzender_pid" ] && kill "$verzender_pid" >/dev/null 2>&1
  [ -n "$kennisgever_pid" ] && kill "$kennisgever_pid" >/dev/null 2>&1
  [ -n "$betaler_pid" ] && kill "$betaler_pid" >/dev/null 2>&1
  [ -n "$financieel_pid" ] && kill "$financieel_pid" >/dev/null 2>&1
  [ -n "$bff_pid" ] && kill "$bff_pid" >/dev/null 2>&1
  [ -n "$werkplek_pid" ] && kill "$werkplek_pid" >/dev/null 2>&1
  [ -n "$portaal_bff_pid" ] && kill "$portaal_bff_pid" >/dev/null 2>&1
  [ -n "$portaal_pid" ] && kill "$portaal_pid" >/dev/null 2>&1
  dc down -v --remove-orphans >/dev/null 2>&1
  rm -f "$envbestand"
}
trap 'status=$?; opruimen; overzicht $status' EXIT

# psql in de postgres-container; $1 is de SQL, $2 optioneel "gebruiker database".
psql_beheer() { dc exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" -d beheer -Atc \"$1\""; }
# Lidmaatschappen van teams buiten het standaardteam, in alle gemeenten. De specificaties en axe maken teams met
# Tara als teamleider en moeten hun lidmaatschappen weer weghalen, anders groeit haar teamwerkvoorraad in een
# omgeving die blijft staan (#275, LES-0011).
teamleden_buiten_standaard() {
  local gemeente aantal totaal=0
  for gemeente in vlietdorp heuvelstad; do
    aantal=$(dc exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" -d gemeente_$gemeente -Atc \"select count(*) from teamlid where team <> 'standaard'\"")
    totaal=$((totaal + aantal))
  done
  echo "$totaal"
}
psql_als() { # rol, wachtwoordvariabele, database
  dc exec -T postgres sh -c "PGPASSWORD=\"\$$2\" psql -h 127.0.0.1 -U $1 -d $3 -Atc 'select current_database()'" 2>&1
}

echo "Omgeving starten (project $project, deel: $omgeving_deel)..."
if ! dc up -d --wait --wait-timeout 300 --quiet-pull; then
  nok "de omgeving wordt gezond"
  dc ps
  dc logs --tail 40
  exit 1
fi

for dienst in postgres keycloak objectopslag mailpit; do
  status=$(dc ps --format '{{.Health}}' "$dienst")
  if [ "$status" = "healthy" ]; then ok "$dienst is gezond"; else nok "$dienst is gezond (status: $status)"; fi
done

deel="Scheiding tussen gemeenten"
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
  # Elke andere rol uit de lijst (ADR-0012, ADR-0050) komt ook alleen bij de eigen gemeente.
  while read -r rol; do
    [ "$rol" = app ] && continue
    variabele=$(echo "${rol}_$1_PASSWORD" | tr '[:lower:]' '[:upper:]')
    uitkomst=$(psql_als "${rol}_$1" "$variabele" "gemeente_$2" </dev/null)
    if echo "$uitkomst" | grep -q "does not have CONNECT privilege"; then
      ok "${rol}_$1 wordt geweigerd bij gemeente_$2"
    else
      nok "${rol}_$1 wordt geweigerd bij gemeente_$2 ($uitkomst)"
    fi
  done <infra/compose/init/rollen-per-gemeente.txt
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
s3_poort=$(dc port objectopslag 8333 | sed 's/.*://')
export OBJECTOPSLAG_URL="http://127.0.0.1:$s3_poort"
# Mailpit (ADR-0031): SMTP voor de kennisgever, de HTTP-API voor de tests.
export SMTP_HOST=127.0.0.1 SMTP_PORT="$(dc port mailpit 1025 | sed 's/.*://')" SMTP_TLS=nee
export MAILPIT_URL="http://127.0.0.1:$(dc port mailpit 8025 | sed 's/.*://')"

# De objectopslag (ADR-0030) is niet open: zonder sleutel geen lijst van buckets. De rest van de
# scheiding (per gemeente, alleen toevoegen) toetsen de integratietests van de API.
deel="Objectopslag"
s3_anoniem=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$OBJECTOPSLAG_URL/")
if [ "$s3_anoniem" = "403" ]; then ok "objectopslag weigert zonder sleutel"; else nok "objectopslag weigert zonder sleutel (HTTP $s3_anoniem)"; fi

# Clients werkplek (ADR-0018) en portaal (ADR-0026): per realm een wegwerpsecret via de Admin REST
# API; het secret staat nooit in de realm-bestanden. Daarna: Keycloak weigert een fout secret en
# accepteert het juiste (een ongeldige code geeft dan invalid_grant). Keycloak 26.8 meldt een fout
# secret als unauthorized_client, niet als invalid_client uit RFC 6749 (waargenomen 2026-10-17).
deel="Keycloak"
beheertoken=$(curl -s -X POST "$KEYCLOAK_URL/realms/master/protocol/openid-connect/token" \
  -d grant_type=password -d client_id=admin-cli \
  --data-urlencode "username=$KEYCLOAK_ADMIN_USER" --data-urlencode "password=$KEYCLOAK_ADMIN_PASSWORD" | jq -r .access_token)
tokenfout() { # realm, client, redirect-URI, secret
  curl -s -X POST "$KEYCLOAK_URL/realms/$1/protocol/openid-connect/token" \
    -d grant_type=authorization_code -d client_id="$2" --data-urlencode "client_secret=$4" \
    -d code=ongeldig -d redirect_uri="$3" | jq -r .error
}
for paar in "werkplek http://localhost:5173" "portaal http://localhost:5174"; do
  set -- $paar
  app=$1 app_url=$2
  for gemeente in vlietdorp heuvelstad; do
    client=$(curl -s -H "Authorization: Bearer $beheertoken" \
      "$KEYCLOAK_URL/admin/realms/$gemeente/clients?clientId=$app" | jq -r '.[0].id // empty')
    secret=""
    [ -n "$client" ] && secret=$(curl -s -X POST -H "Authorization: Bearer $beheertoken" \
      "$KEYCLOAK_URL/admin/realms/$gemeente/clients/$client/client-secret" | jq -r '.value // empty')
    if [ -z "$secret" ]; then nok "client $app met wegwerpsecret in $gemeente"; continue; fi
    export "$(echo "$app" | tr '[:lower:]' '[:upper:]')_CLIENT_SECRET_$(echo "$gemeente" | tr '[:lower:]' '[:upper:]')=$secret"
    fout_secret=$(tokenfout "$gemeente" "$app" "$app_url/auth/terug" "fout-$secret")
    juist_secret=$(tokenfout "$gemeente" "$app" "$app_url/auth/terug" "$secret")
    if [ "$fout_secret" = "unauthorized_client" ] && [ "$juist_secret" = "invalid_grant" ]; then
      ok "client $app in $gemeente: juist secret geaccepteerd, fout secret geweigerd"
    else
      nok "client $app in $gemeente: juist secret geaccepteerd, fout secret geweigerd (fout: $fout_secret, juist: $juist_secret)"
    fi
  done
done

# De testclient (wachtwoordgrant) staat niet in de realm-export (dreigingsmodel M2); de
# integratie- en acceptatietests hebben hem nodig, dus hier en alleen hier komt hij erbij.
if bash scripts/ci/testclient.sh >/dev/null; then
  ok "testclient alleen in de testomgeving aangemaakt"
else
  nok "testclient alleen in de testomgeving aangemaakt"
fi

deel="API"
# De API leest de XSD's van iWmo bij de start, en de integratietest van het bekendmaken toetst er de WMO301 tegen
# (ADR-0039, R-031). Ze staan niet in de repository; het script haalt ze op en toetst de checksum.
if bash scripts/ci/iwmo-xsd.sh >/dev/null; then ok "XSD's van iWmo aanwezig, checksum klopt"; else nok "XSD's van iWmo aanwezig, checksum klopt"; fi
if bash scripts/ci/ijw-xsd.sh >/dev/null; then ok "XSD's van iJw aanwezig, checksum klopt"; else nok "XSD's van iJw aanwezig, checksum klopt"; fi
if pnpm --silent --filter @uitvoeringsplatform/api migreer; then ok "migraties in elke gemeente"; else nok "migraties in elke gemeente"; fi
if in_basis; then
  samenvatting_kop "Integratietests API"
  if pnpm --silent --filter @uitvoeringsplatform/api test:integratie; then ok "integratietests API"; else nok "integratietests API"; fi
fi

# Acceptatietests: de goedgekeurde specificaties tegen de gebouwde API (ADR-0016).
api_poort=$(node -e "const s=require('net').createServer().listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})")
if pnpm --silent --filter @uitvoeringsplatform/api build; then
  # Herstel uit een back-up van vóór een migratie (ADR-0021, aanvulling 2026-11-14; LES-0014): herstel-cli en de
  # echte migraties op een wegwerpgemeente in deze postgres. psql, pg_dump en pg_restore in de container.
  deel="Herstel"
  if in_basis; then
    if PG_COMMANDO="docker compose -p $project --env-file $envbestand -f infra/compose/docker-compose.yml -f scripts/ci/omgeving-test.override.yml exec -T postgres" \
      bash scripts/ci/test-herstel-schema.sh; then
      ok "herstel uit een back-up van vóór een migratie, en een migratie die faalt verandert niets"
    else
      nok "herstel uit een back-up van vóór een migratie, en een migratie die faalt verandert niets"
    fi
  fi
  deel="API"
  # Elke seconde een ronde over de verzoeken van aanbieders (R-110 van jeugd), zoals bij de ketenverzender naast de specificaties.
  JEUGDVERZOEKEN_INTERVAL_SECONDEN=1 HOST=127.0.0.1 PORT="$api_poort" node apps/api/dist/main.js >"$envbestand.api.log" 2>&1 &
  api_pid=$!
  if curl -s -o /dev/null --max-time 5 --retry 30 --retry-connrefused --retry-delay 1 "http://127.0.0.1:$api_poort/health"; then
    export API_URL="http://127.0.0.1:$api_poort"
    # Gereedheid (ADR-0014, aanvullingen 2026-12-05 en 2026-12-23): zonder token 200 als minstens één gemeente te bedienen
    # is, en alleen de status in het antwoord. Of dat voor elke gemeente geldt, staat alleen in de log: daar meldt de
    # API een gemeente die niet antwoordt of een schema dat achterloopt.
    gereed=$(curl -s --max-time 10 -w ' %{http_code}' "http://127.0.0.1:$api_poort/gereed")
    if [ "$gereed" = '{"status":"gereed"} 200' ] && ! grep -q 'gereedheid:' "$envbestand.api.log"; then
      ok "API gereed: elke gemeente is te bedienen"
    else
      nok "API gereed: elke gemeente is te bedienen (kreeg: $gereed; log: $(grep 'gereedheid:' "$envbestand.api.log" | tail -3))"
    fi
    teamleden_voor=$(teamleden_buiten_standaard)
    if in_basis; then
      # De kennisgever naast de specificaties via de API (ADR-0031; besluit van Matthijs, 2026-12-09): de scenario's over
      # de mail in berichten-en-kennisgeving.feature wachten op zijn auditregel en lezen de mail in Mailpit. Elke seconde
      # een ronde, zodat een stap binnen zijn time-out klaar is (LES-0016). De browserrun heeft hem niet nodig.
      KENNISGEVER_INTERVAL_SECONDEN=1 PORTAAL_URL=http://localhost:5174 \
        node apps/api/dist/kennisgever/main.js >"$envbestand.kennisgever-specificaties.log" 2>&1 &
      kennisgever_pid=$!
      verzender_naast_starten api
      betaler_naast_starten api
      if pnpm --silent --filter @uitvoeringsplatform/acceptatietests acceptatie; then
        ok "acceptatietests (specificaties)"
      else
        nok "acceptatietests (specificaties)"
      fi
      verzender_naast_stoppen "via de API"
      betaler_naast_stoppen "via de API"
      kill "$kennisgever_pid" >/dev/null 2>&1
      wait "$kennisgever_pid" 2>/dev/null
      kennisgever_pid=
      if grep -q "@" "$envbestand.kennisgever-specificaties.log"; then
        nok "geen e-mailadres in de log van de kennisgever naast de specificaties"
      else
        ok "geen e-mailadres in de log van de kennisgever naast de specificaties"
      fi
      rm -f "$envbestand.kennisgever-specificaties.log"
      # Inloggen en /api/* via de BFF van de werkplek en die van het portaal, tegen de echte
      # Keycloak en deze API (ADR-0018, ADR-0026).
      deel="BFF"
      samenvatting_kop "Integratietests BFF"
      if WERKPLEK_URL=http://localhost:5173 PORTAAL_URL=http://localhost:5174 \
        pnpm --silent --filter @uitvoeringsplatform/bff test:integratie; then
        ok "integratietests BFF (inloggen en API)"
      else
        nok "integratietests BFF (inloggen en API)"
      fi
    fi
  else
    nok "API start voor de acceptatietests"
    tail -20 "$envbestand.api.log"
  fi
  rm -f "$envbestand.api.log"
else
  nok "API bouwen voor de acceptatietests"
fi

# Dezelfde specificaties via de werkplek in de browser (ADR-0006): de gebouwde werkplek in
# vite preview op localhost:5173 (de redirect-URI van de client werkplek), met /auth en /api
# naar de BFF. Vereist Chromium van Playwright; in CI installeert ci.yml de systeembibliotheken.
# De specificaties alleen in het deel `browser`, axe op de werkplek alleen in het deel `basis`.
werkplek_in_de_browser() {
  deel="Werkplek in de browser"
  if curl -s -o /dev/null "http://localhost:5173/"; then
    nok "poort 5173 is bezet (draait de devserver van de werkplek nog?)"
    return
  fi
  if ! pnpm --silent --filter @uitvoeringsplatform/acceptatietests exec playwright install chromium >/dev/null; then
    nok "Chromium voor de browserdriver installeren"
    return
  fi
  if ! pnpm --silent --filter @uitvoeringsplatform/werkplek build >/dev/null; then
    nok "werkplek bouwen"
    return
  fi
  (cd apps/werkplek && BFF_PORT="$bff_poort" exec node node_modules/vite/bin/vite.js preview --logLevel warn) >"$envbestand.werkplek.log" 2>&1 &
  werkplek_pid=$!
  if ! curl -s -o /dev/null --max-time 5 --retry 30 --retry-connrefused --retry-delay 1 "http://localhost:5173/"; then
    nok "werkplek start in vite preview"
    tail -20 "$envbestand.werkplek.log"
    return
  fi
  if in_browser; then
    # Ook het portaal (portaal_starten draait eerst): melden is een kernhandeling via het portaal (ADR-0006).
    verzender_naast_starten browser
    betaler_naast_starten browser
    if DRIVER=browser WERKPLEK_URL=http://localhost:5173 PORTAAL_URL=http://localhost:5174 \
      pnpm --silent --filter @uitvoeringsplatform/acceptatietests acceptatie; then
      ok "acceptatietests via de browser (specificaties)"
    else
      nok "acceptatietests via de browser (specificaties)"
    fi
    verzender_naast_stoppen "via de browser"
    betaler_naast_stoppen "via de browser"
  fi
  if in_basis; then
    # Toegankelijkheid van de werkplek met axe (WCAG A en AA), op dezelfde draaiende werkplek. Met de ketenverzender
    # ernaast: de check wacht op de taak retourbericht die hij maakt (ADR-0038, aanvulling 2026-12-20).
    verzender_naast_starten axe
    if WERKPLEK_URL=http://localhost:5173 PORTAAL_URL=http://localhost:5174 \
      pnpm --silent --filter @uitvoeringsplatform/acceptatietests toegankelijkheid; then
      ok "toegankelijkheid werkplek (axe, WCAG A en AA)"
    else
      nok "toegankelijkheid werkplek (axe, WCAG A en AA)"
    fi
    verzender_naast_stoppen "bij axe op de werkplek"
  fi
  rm -f "$envbestand.werkplek.log"
}

# Het portaal in de browser (ADR-0026): de gebouwde BFF met BFF_APP=portaal en het gebouwde portaal
# in vite preview op localhost:5174 (de redirect-URI van de client portaal), onder dezelfde
# securityheaders. Het start vóór de specificaties via de browser, die erin melden; daarna axe, op
# elk scherm, op telefoon- en laptopformaat. Geeft 1 als het portaal niet draait.
portaal_starten() {
  deel="Portaal in de browser"
  if curl -s -o /dev/null "http://localhost:5174/"; then
    nok "poort 5174 is bezet (draait de devserver van het portaal nog?)"
    return 1
  fi
  local poort
  poort=$(vrije_poort)
  HOST=127.0.0.1 BFF_PORT="$poort" BFF_APP=portaal API_URL="http://127.0.0.1:$api_poort" \
    PORTAAL_URL=http://localhost:5174 node apps/bff/dist/main.js >"$envbestand.portaal-bff.log" 2>&1 &
  portaal_bff_pid=$!
  if ! curl -s -o /dev/null --max-time 5 --retry 30 --retry-connrefused --retry-delay 1 "http://127.0.0.1:$poort/health"; then
    nok "BFF van het portaal start"
    tail -20 "$envbestand.portaal-bff.log"
    return 1
  fi
  ok "BFF van het portaal start (BFF_APP=portaal)"
  if ! pnpm --silent --filter @uitvoeringsplatform/portaal build >/dev/null; then
    nok "portaal bouwen"
    return 1
  fi
  (cd apps/portaal && BFF_PORT="$poort" exec node node_modules/vite/bin/vite.js preview --logLevel warn) >"$envbestand.portaal.log" 2>&1 &
  portaal_pid=$!
  if ! curl -s -o /dev/null --max-time 5 --retry 30 --retry-connrefused --retry-delay 1 "http://localhost:5174/"; then
    nok "portaal start in vite preview"
    tail -20 "$envbestand.portaal.log"
    return 1
  fi
}

portaal_toegankelijkheid() {
  deel="Portaal in de browser"
  if WERKPLEK_URL=http://localhost:5173 PORTAAL_URL=http://localhost:5174 \
    pnpm --silent --filter @uitvoeringsplatform/acceptatietests toegankelijkheid:portaal; then
    ok "toegankelijkheid portaal (axe, WCAG A en AA, telefoon en laptop)"
  else
    nok "toegankelijkheid portaal (axe, WCAG A en AA, telefoon en laptop)"
  fi
  # Na uitloggen en Terug geen persoonsgegevens, in Chromium met de bfcache aan (dreigingsmodel VS8).
  # Werkplek en portaal draaien nog allebei in vite preview.
  if WERKPLEK_URL=http://localhost:5173 PORTAAL_URL=http://localhost:5174 \
    pnpm --silent --filter @uitvoeringsplatform/acceptatietests terug-na-uitloggen; then
    ok "terug na uitloggen: geen persoonsgegevens (werkplek en portaal, bfcache)"
  else
    nok "terug na uitloggen: geen persoonsgegevens (werkplek en portaal, bfcache)"
  fi
  # Wegklikken uit het verslag met wijzigingen die nog niet zijn opgeslagen: de vraag van de browser (#272).
  if WERKPLEK_URL=http://localhost:5173 \
    pnpm --silent --filter @uitvoeringsplatform/acceptatietests wegklikken-verslag; then
    ok "wegklikken uit het verslag: de vraag van de browser alleen bij wijzigingen (#272)"
  else
    nok "wegklikken uit het verslag: de vraag van de browser alleen bij wijzigingen (#272)"
  fi
}

# Een regel in de log van een proces: JSON, met de gemeente en de tekst naast elkaar (ADR-0003, aanvulling 2026-12-25).
meldt() { grep -qF "\"gemeente\":\"$1\",\"tekst\":\"$2" "$3"; } # gemeente of -, begin van de tekst, logbestand

# De gebouwde kennisgever (ADR-0031): start als de eigen rol, rondt per gemeente een ronde af, schrijft
# geen adres in de log en stopt netjes bij SIGTERM. Wat hij verstuurt, toetsen de integratietests.
kennisgever_controleren() {
  deel="Kennisgever"
  local log="$envbestand.kennisgever.log" pid gemeente status
  local hartslag="$envbestand.hartslag"
  KENNISGEVER_INTERVAL_SECONDEN=1 PORTAAL_URL=http://localhost:5174 KENNISGEVER_HARTSLAG="$hartslag" \
    node apps/api/dist/kennisgever/main.js >"$log" 2>&1 &
  pid=$!
  for gemeente in vlietdorp heuvelstad; do
    for _ in $(seq 1 30); do
      meldt "$gemeente" "eerste ronde klaar" "$log" && break
      sleep 1
    done
    if meldt "$gemeente" "eerste ronde klaar" "$log"; then
      ok "kennisgever rondt een ronde af in $gemeente"
    else
      nok "kennisgever rondt een ronde af in $gemeente"
      tail -20 "$log"
    fi
  done
  # De probe uit het cluster (ADR-0031, aanvulling 2026-12-05): levend met een verse hartslag, niet met een oude.
  if KENNISGEVER_INTERVAL_SECONDEN=1 KENNISGEVER_HARTSLAG="$hartslag" node apps/api/dist/kennisgever/probe.js; then
    ok "probe van de kennisgever: levend zolang de lus loopt"
  else
    nok "probe van de kennisgever: levend zolang de lus loopt"
  fi
  kill -TERM "$pid" >/dev/null 2>&1
  wait "$pid"
  status=$?
  echo $(($(date +%s) * 1000 - 10 * 60 * 1000)) >"$hartslag"
  if KENNISGEVER_INTERVAL_SECONDEN=1 KENNISGEVER_HARTSLAG="$hartslag" node apps/api/dist/kennisgever/probe.js 2>/dev/null; then
    nok "probe van de kennisgever: niet levend met een hartslag van tien minuten oud"
  else
    ok "probe van de kennisgever: niet levend met een hartslag van tien minuten oud"
  fi
  rm -f "$hartslag"
  if [ "$status" -eq 0 ] && meldt - "kennisgever: gestopt" "$log"; then
    ok "kennisgever stopt netjes bij SIGTERM"
  else
    nok "kennisgever stopt netjes bij SIGTERM (status $status)"
    tail -20 "$log"
  fi
  if grep -q "@" "$log"; then nok "geen e-mailadres in de log van de kennisgever"; else ok "geen e-mailadres in de log van de kennisgever"; fi
  rm -f "$log"
}
in_basis && [ -f apps/api/dist/kennisgever/main.js ] && kennisgever_controleren

# De gebouwde ketenverzender (ADR-0038, optie 4A): start als de eigen rol, leest de XSD's, rondt per gemeente een
# ronde af, schrijft geen BSN in de log en stopt netjes bij SIGTERM. Wat hij verstuurt en verwerkt, toetsen de
# integratietests. De keten is nagebootst in het proces zelf: er gaat niets naar buiten.
ketenverzender_controleren() {
  deel="Ketenverzender"
  local log="$envbestand.ketenverzender.log" pid gemeente status
  local hartslag="$envbestand.hartslag-ketenverzender"
  KETENVERZENDER_INTERVAL_SECONDEN=1 KETENVERZENDER_HARTSLAG="$hartslag" \
    node apps/api/dist/ketenverzender/main.js >"$log" 2>&1 &
  pid=$!
  for gemeente in vlietdorp heuvelstad; do
    for _ in $(seq 1 30); do
      meldt "$gemeente" "eerste ronde klaar" "$log" && break
      sleep 1
    done
    if meldt "$gemeente" "eerste ronde klaar" "$log"; then
      ok "ketenverzender rondt een ronde af in $gemeente"
    else
      nok "ketenverzender rondt een ronde af in $gemeente"
      tail -20 "$log"
    fi
  done
  if KETENVERZENDER_INTERVAL_SECONDEN=1 KETENVERZENDER_HARTSLAG="$hartslag" node apps/api/dist/ketenverzender/probe.js; then
    ok "probe van de ketenverzender: levend zolang de lus loopt"
  else
    nok "probe van de ketenverzender: levend zolang de lus loopt"
  fi
  kill -TERM "$pid" >/dev/null 2>&1
  wait "$pid"
  status=$?
  echo $(($(date +%s) * 1000 - 10 * 60 * 1000)) >"$hartslag"
  if KETENVERZENDER_INTERVAL_SECONDEN=1 KETENVERZENDER_HARTSLAG="$hartslag" node apps/api/dist/ketenverzender/probe.js 2>/dev/null; then
    nok "probe van de ketenverzender: niet levend met een hartslag van tien minuten oud"
  else
    ok "probe van de ketenverzender: niet levend met een hartslag van tien minuten oud"
  fi
  rm -f "$hartslag"
  if [ "$status" -eq 0 ] && meldt - "ketenverzender: gestopt" "$log"; then
    ok "ketenverzender stopt netjes bij SIGTERM"
  else
    nok "ketenverzender stopt netjes bij SIGTERM (status $status)"
    tail -20 "$log"
  fi
  # Een BSN is negen cijfers op een rij; de log noemt alleen gemeenten, aantallen en interne ID's (KB-I3).
  if grep -Eq "(^|[^0-9a-f-])[0-9]{9}([^0-9a-f-]|$)" "$log"; then nok "geen BSN in de log van de ketenverzender"; else ok "geen BSN in de log van de ketenverzender"; fi
  rm -f "$log"
}
in_basis && [ -f apps/api/dist/ketenverzender/main.js ] && ketenverzender_controleren

# Het gebouwde betaalproces en het nagebootste financiële systeem (ADR-0049): het systeem krijgt een eigen database op dezelfde postgres, en geen rol van
# een gemeente komt erin, of andersom. Het betaalproces start als de eigen rol, rondt per gemeente een ronde af en stopt netjes bij SIGTERM. In de log staat
# geen rekeningnummer of BSN. Hoe het een opdracht aanbiedt en wat het bij een time-out doet, toetsen de integratietests.
betaler_controleren() {
  deel="Betaler"
  local log="$envbestand.betaler.log" systeemlog="$envbestand.financieel.log" hartslag="$envbestand.hartslag-betaler" gemeente status uitkomst poort_systeem
  poort_systeem=$(vrije_poort)
  if node apps/api/dist/financieel-nagebootst/inrichten-cli.js >/dev/null && node apps/api/dist/financieel-nagebootst/inrichten-cli.js >/dev/null; then
    ok "database van het nagebootste financiële systeem ingericht, ook een tweede keer"
  else
    nok "database van het nagebootste financiële systeem ingericht, ook een tweede keer"
    return
  fi
  for gemeente in vlietdorp heuvelstad; do
    uitkomst=$(dc exec -T -e PGPASSWORD="$FINANCIEEL_NAGEBOOTST_PASSWORD" postgres \
      psql -h 127.0.0.1 -U financieel_nagebootst -d "gemeente_$gemeente" -Atc 'select 1' </dev/null 2>&1)
    if echo "$uitkomst" | grep -q "does not have CONNECT privilege"; then
      ok "het nagebootste financiële systeem wordt geweigerd bij gemeente_$gemeente"
    else
      nok "het nagebootste financiële systeem wordt geweigerd bij gemeente_$gemeente ($uitkomst)"
    fi
    uitkomst=$(psql_als "betaler_$gemeente" "BETALER_$(echo "$gemeente" | tr '[:lower:]' '[:upper:]')_PASSWORD" financieel_nagebootst </dev/null)
    if echo "$uitkomst" | grep -q "does not have CONNECT privilege"; then
      ok "betaler_$gemeente wordt geweigerd bij de database van het financiële systeem"
    else
      nok "betaler_$gemeente wordt geweigerd bij de database van het financiële systeem ($uitkomst)"
    fi
  done
  FINANCIEEL_NAGEBOOTST_PORT="$poort_systeem" node apps/api/dist/financieel-nagebootst/main.js >"$systeemlog" 2>&1 &
  financieel_pid=$!
  if curl -s -f -o /dev/null --max-time 5 --retry 30 --retry-connrefused --retry-delay 1 "http://127.0.0.1:$poort_systeem/health"; then
    ok "het nagebootste financiële systeem antwoordt"
  else
    nok "het nagebootste financiële systeem antwoordt"
    tail -20 "$systeemlog"
  fi
  FINANCIEEL_SYSTEEM_URL="http://127.0.0.1:$poort_systeem" BETALER_INTERVAL_SECONDEN=1 BETALER_HARTSLAG="$hartslag" \
    node apps/api/dist/betaler/main.js >"$log" 2>&1 &
  betaler_pid=$!
  for gemeente in vlietdorp heuvelstad; do
    for _ in $(seq 1 30); do
      meldt "$gemeente" "eerste ronde klaar" "$log" && break
      sleep 1
    done
    if meldt "$gemeente" "eerste ronde klaar" "$log"; then
      ok "betaalproces rondt een ronde af in $gemeente"
    else
      nok "betaalproces rondt een ronde af in $gemeente"
      tail -20 "$log"
    fi
  done
  if FINANCIEEL_SYSTEEM_URL="http://127.0.0.1:$poort_systeem" BETALER_INTERVAL_SECONDEN=1 BETALER_HARTSLAG="$hartslag" \
    node apps/api/dist/betaler/probe.js; then
    ok "probe van het betaalproces: levend zolang de lus loopt"
  else
    nok "probe van het betaalproces: levend zolang de lus loopt"
  fi
  kill -TERM "$betaler_pid" >/dev/null 2>&1
  wait "$betaler_pid"
  status=$?
  betaler_pid=
  if [ "$status" -eq 0 ] && meldt - "betaler: gestopt" "$log"; then
    ok "betaalproces stopt netjes bij SIGTERM"
  else
    nok "betaalproces stopt netjes bij SIGTERM (status $status)"
    tail -20 "$log"
  fi
  kill -TERM "$financieel_pid" >/dev/null 2>&1
  wait "$financieel_pid"
  status=$?
  financieel_pid=
  if [ "$status" -eq 0 ]; then
    ok "het nagebootste financiële systeem stopt netjes bij SIGTERM"
  else
    nok "het nagebootste financiële systeem stopt netjes bij SIGTERM (status $status)"
    tail -20 "$systeemlog"
  fi
  # Zonder de uitdrukkelijke keuze voor het nagebootste systeem start het betaalproces niet.
  if env -u FINANCIEEL_SYSTEEM FINANCIEEL_SYSTEEM_URL="http://127.0.0.1:$poort_systeem" node apps/api/dist/betaler/main.js >/dev/null 2>&1; then
    nok "betaalproces start niet zonder FINANCIEEL_SYSTEEM"
  else
    ok "betaalproces start niet zonder FINANCIEEL_SYSTEEM"
  fi
  if grep -Eq "(^|[^0-9a-f-])[0-9]{9}([^0-9a-f-]|$)|[A-Z]{2}[0-9]{2}[A-Z]{4}[0-9]" "$log" "$systeemlog"; then
    nok "geen BSN of rekeningnummer in de log van het betaalproces en het financiële systeem"
  else
    ok "geen BSN of rekeningnummer in de log van het betaalproces en het financiële systeem"
  fi
  rm -f "$log" "$systeemlog" "$hartslag"
}
in_basis && [ -f apps/api/dist/betaler/main.js ] && betaler_controleren

# Het gebouwde beheercommando dat vernietigt (ADR-0041, optie 6A), alleen als proef: het start als de eigen rol van
# één gemeente, zonder het wachtwoord van de andere, toont wat het zou doen en verandert niets. Een tikfout in de
# opdracht vernietigt niets. Wat het echt vernietigt en weigert, toetsen de integratietests, op eigen zaken.
vernietiger_controleren() {
  deel="Vernietiger"
  local log="$envbestand.vernietiger.log" voor na status
  voor=$(dc exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" -d gemeente_vlietdorp -Atc \"select count(*) from melding\"")
  env -u VERNIETIGER_HEUVELSTAD_PASSWORD node apps/api/dist/vernietiger/main.js vlietdorp >"$log" 2>&1
  status=$?
  na=$(dc exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" -d gemeente_vlietdorp -Atc \"select count(*) from melding\"")
  if [ "$status" -eq 0 ] && grep -q "^vlietdorp: proef: er wordt niets vernietigd" "$log" &&
    grep -q "^vlietdorp: klaar: zou vernietigen " "$log" && [ -n "$voor" ] && [ "$voor" = "$na" ]; then
    ok "vernietiger als proef: toont wat hij zou doen en verandert niets"
  else
    nok "vernietiger als proef: toont wat hij zou doen en verandert niets (status $status, meldingen $voor en $na)"
    tail -20 "$log"
  fi
  # Een BSN is negen cijfers op een rij; de log noemt alleen nummers van zaken, redenen en aantallen.
  if grep -Eq "(^|[^0-9a-f-])[0-9]{9}([^0-9a-f-]|$)" "$log"; then nok "geen BSN in de log van de vernietiger"; else ok "geen BSN in de log van de vernietiger"; fi
  for opdracht in "" "vlietdorp --voeruit" "vlietdorp heuvelstad --voer-uit" "onbekend --voer-uit"; do
    # shellcheck disable=SC2086 # de opdracht is bewust in woorden gesplitst
    node apps/api/dist/vernietiger/main.js $opdracht >"$log" 2>&1
    status=$?
    if [ "$status" -eq 2 ]; then
      ok "vernietiger weigert de opdracht '$opdracht'"
    else
      nok "vernietiger weigert de opdracht '$opdracht' (status $status)"
      tail -5 "$log"
    fi
  done
  # Echt vernietigen vraagt de sleutel beheer van de objectopslag vóór er iets gebeurt (ADR-0041, optie 4A).
  env -u OBJECTOPSLAG_BEHEER_PASSWORD node apps/api/dist/vernietiger/main.js vlietdorp --voer-uit --zaak=bestaat-niet >"$log" 2>&1
  status=$?
  if [ "$status" -eq 2 ] && grep -q "^vlietdorp: de objectopslag is niet ingesteld; er is niets vernietigd" "$log"; then
    ok "vernietiger weigert --voer-uit zonder de sleutel van de objectopslag"
  else
    nok "vernietiger weigert --voer-uit zonder de sleutel van de objectopslag (status $status)"
    tail -5 "$log"
  fi
  # Een echte run op een zaak die niet bestaat: de database en de objectopslag antwoorden, en er verandert niets.
  node apps/api/dist/vernietiger/main.js vlietdorp --voer-uit --zaak=bestaat-niet >"$log" 2>&1
  status=$?
  na=$(dc exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" -d gemeente_vlietdorp -Atc \"select count(*) from melding\"")
  if [ "$status" -eq 0 ] && grep -q "^vlietdorp: klaar: vernietigd 0 zaken " "$log" &&
    grep -q "^vlietdorp: objecten: verwijderd 0 objecten " "$log" &&
    grep -q "^vlietdorp: register: bijgewerkt, " "$log" && [ "$voor" = "$na" ]; then
    ok "vernietiger met --voer-uit op een zaak die niet bestaat: niets vernietigd, en het register bijgewerkt"
  else
    nok "vernietiger met --voer-uit op een zaak die niet bestaat: niets vernietigd, en het register bijgewerkt (status $status, meldingen $voor en $na)"
    tail -5 "$log"
  fi
  rm -f "$log"
}
in_basis && [ -f apps/api/dist/vernietiger/main.js ] && vernietiger_controleren

# De gebouwde BFF start met de wegwerpsecrets en noemt de gemeenten (ADR-0018).
bff_poort=$(vrije_poort)
deel="BFF"
if pnpm --silent --filter @uitvoeringsplatform/bff build; then
  HOST=127.0.0.1 BFF_PORT="$bff_poort" API_URL="http://127.0.0.1:$api_poort" WERKPLEK_URL=http://localhost:5173 \
    node apps/bff/dist/main.js >"$envbestand.bff.log" 2>&1 &
  bff_pid=$!
  if curl -s -o /dev/null --max-time 5 --retry 30 --retry-connrefused --retry-delay 1 "http://127.0.0.1:$bff_poort/health"; then
    gemeenten=$(curl -s "http://127.0.0.1:$bff_poort/auth/gemeenten" | jq -c '[.[].id]')
    if [ "$gemeenten" = '["vlietdorp","heuvelstad"]' ]; then ok "BFF start en noemt de gemeenten"; else nok "BFF noemt de gemeenten ($gemeenten)"; fi
    if portaal_starten; then
      werkplek_in_de_browser
      in_basis && portaal_toegankelijkheid
      rm -f "$envbestand.portaal.log" "$envbestand.portaal-bff.log"
      # Na de specificaties (API en browser), axe en Terug na uitloggen, voor zover dit deel ze draait: geen
      # lidmaatschap van een testteam over.
      deel="Opruimen"
      teamleden_na=$(teamleden_buiten_standaard)
      if [ -n "${teamleden_voor:-}" ] && [ "$teamleden_na" = "$teamleden_voor" ]; then
        ok "de tests laten geen lidmaatschap van een team achter ($teamleden_na buiten het standaardteam, zoals ervoor)"
      else
        nok "de tests laten geen lidmaatschap van een team achter (ervoor ${teamleden_voor:-onbekend}, erna $teamleden_na)"
      fi
    else
      nok "de werkplek en het portaal in de browser (het portaal draait niet)"
    fi
  else
    nok "BFF start"
    tail -20 "$envbestand.bff.log"
  fi
  rm -f "$envbestand.bff.log"
else
  nok "BFF bouwen"
fi

exit $fout
