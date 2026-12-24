#!/bin/bash
# Oefent de uitval van één gemeente in het lokale cluster (AUD-007, AUD-048; ADR-0014, aanvulling 2026-12-23), langs de weg
# van een medewerker: nginx, BFF, Service en API. Logt in als fatima (vlietdorp) en iris (heuvelstad) en controleert:
#   - de database van vlietdorp weg, langer dan drie probes van vijf seconden: heuvelstad krijgt elke keer 200, vlietdorp 503,
#     en de API blijft in dienst zonder herstart. Daarna werkt vlietdorp weer;
#   - het schema van vlietdorp achter op de code: vlietdorp 503, heuvelstad 200, en na de migratie weer allebei;
#   - elke database weg: de API gaat uit dienst en start niet opnieuw; daarna komt ze vanzelf terug.
# De uitval is een database die geen verbindingen aanneemt, en het oude schema is de naam van de laatste migratie die even
# ontbreekt. Er verandert geen gegeven van een gemeente, en het script zet alles terug, ook als een controle faalt.
# Alleen het lokale cluster (controleer_context). Zet verse wachtwoorden voor de testgebruikers en logt twee keer in; is de
# inloglimiet van die minuut op, dan wacht het script een minuut.
# Gebruik: bash scripts/cluster/oefen-uitval.sh   (na pnpm cluster:op)
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

controleer_context
for gemeente in "${GEMEENTEN[@]}"; do controleer_gemeente "$gemeente"; done
fouten=0
ok() { echo "ok: $1"; }
nok() { echo "FOUT: $1"; fouten=$((fouten + 1)); }

sql() { # database, SQL; als beheerrol
  in_postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -qtAc "$2"' _ "$1" "$2"
}
sluit() { # gemeente: de database neemt geen verbindingen meer aan
  sql beheer "alter database gemeente_$1 allow_connections false"
  sql beheer "select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = 'gemeente_$1'" >/dev/null
}
open() { sql beheer "alter database gemeente_$1 allow_connections true"; }

# De laatste migratie van vlietdorp, om terug te zetten: "naam|tijdstip".
laatste=$(sql gemeente_vlietdorp "select name || '|' || timestamp from kysely_migration order by name desc limit 1")
[[ "$laatste" =~ ^[0-9]{4}-[a-z0-9-]+\|[0-9TZ:.-]+$ ]] || fout "onverwachte laatste migratie in gemeente_vlietdorp: $laatste"
zet_migratie_terug() {
  sql gemeente_vlietdorp "insert into kysely_migration (name, timestamp) values ('${laatste%%|*}', '${laatste#*|}') on conflict do nothing"
}
potten=$(mktemp -d "${tmp%/}/oefen-uitval.XXXXXX")
opruimen() {
  local g
  for g in "${GEMEENTEN[@]}"; do open "$g" || echo "LET OP: gemeente_$g staat misschien nog dicht" >&2; done
  zet_migratie_terug || echo "LET OP: migratie ${laatste%%|*} ontbreekt misschien nog in gemeente_vlietdorp" >&2
  rm -rf "$potten"
}
trap opruimen EXIT

pod_stand() { # gereed (True of False), en hoe vaak de container herstart is
  k -n "$NS" get pods -l app.kubernetes.io/name=api --field-selector=status.phase=Running \
    -o jsonpath='{range .items[*]}{.status.conditions[?(@.type=="Ready")].status} {.status.containerStatuses[0].restartCount}{end}'
}
# Wat er vanaf nu in de log van de API over de gereedheid komt.
log_sinds() { k -n "$NS" logs deploy/api -c api --since-time="$1" | grep 'gereedheid:' || true; }
nu() { date -u +%Y-%m-%dT%H:%M:%SZ; }

curl_als() { # gemeente, argumenten van curl
  local pot="$potten/$1"
  shift
  curl -sS --cacert "$STAAT/tls/ca.crt" --connect-timeout 5 --max-time 20 -b "$pot" -c "$pot" "$@"
}
log_in() { # gemeente, gebruiker, wachtwoord; via het formulier van Keycloak, zoals de rooktest
  local naar status formulier terug
  read -r status naar < <(curl_als "$1" -o /dev/null -w '%{http_code} %{redirect_url}\n' "$WERKPLEK/auth/inloggen/$1")
  if [ "$status" = 429 ]; then
    sleep 61
    read -r status naar < <(curl_als "$1" -o /dev/null -w '%{http_code} %{redirect_url}\n' "$WERKPLEK/auth/inloggen/$1")
  fi
  [[ "$naar" == "$KEYCLOAK/realms/$1/"* ]] || fout "inloggen in $1 stuurt niet door naar Keycloak (status $status)"
  formulier=$(curl_als "$1" "$naar" | grep -o 'id="kc-form-login"[^>]*action="[^"]*"' | sed 's/.*action="//; s/"$//; s/&amp;/\&/g')
  [ -n "$formulier" ] || fout "geen inlogformulier van Keycloak voor $1"
  terug=$(curl_als "$1" -o /dev/null -w '%{redirect_url}' --data-urlencode "username=$2" --data-urlencode "password=$3" "$formulier")
  [[ "$terug" == "$WERKPLEK/auth/terug?"* ]] || fout "Keycloak stuurt $2 niet terug naar de werkplek"
  curl_als "$1" -o /dev/null "$terug"
  curl_als "$1" "$WERKPLEK/auth/ik" | jq -e --arg g "$1" '.gemeente == $g' >/dev/null || fout "geen sessie voor $2 in $1"
}
werkvoorraad() { # gemeente: "status seconden", via nginx, BFF en Service
  curl_als "$1" -o /dev/null -w '%{http_code} %{time_total}' "$WERKPLEK/api/werkvoorraad" || echo "geen 20"
}
wacht_tot() { # wat, hoogstens seconden, commando...: tot het commando slaagt
  local wat=$1 seconden=$2 start
  shift 2
  start=$(date +%s)
  until "$@"; do
    if [ $(($(date +%s) - start)) -ge "$seconden" ]; then nok "$wat (niet binnen $seconden seconden)"; return 0; fi
    sleep 1
  done
  ok "$wat (na $(($(date +%s) - start)) s)"
}
geeft() { [[ "$(werkvoorraad "$1")" == "$2 "* ]]; }
api_is() { [[ "$(pod_stand)" == "$1 "* ]]; }
log_meldt() { grep -q "$2" <<<"$(log_sinds "$1")"; } # sinds (nu), tekst

meet() { # wat, seconden: elke seconde heuvelstad en vlietdorp
  local einde uit traagst_b=0 traagst_a=0 a="" b="" keer=0 dienst=ja
  einde=$(($(date +%s) + $2))
  while [ "$(date +%s)" -lt "$einde" ]; do
    uit=$(werkvoorraad heuvelstad)
    b="$b${uit%% *}"$'\n'
    traagst_b=$(printf '%s\n%s\n' "$traagst_b" "${uit#* }" | sort -g | tail -1)
    uit=$(werkvoorraad vlietdorp)
    a="$a${uit%% *}"$'\n'
    traagst_a=$(printf '%s\n%s\n' "$traagst_a" "${uit#* }" | sort -g | tail -1)
    [ "$(pod_stand)" = "True $herstarts" ] || dienst="nee ($(pod_stand))"
    keer=$((keer + 1))
    sleep 1
  done
  a=$(sort -u <<<"${a%$'\n'}" | paste -sd, -)
  b=$(sort -u <<<"${b%$'\n'}" | paste -sd, -)
  if [ "$b" = 200 ]; then ok "$1: heuvelstad $keer keer 200, traagst ${traagst_b}s"; else nok "$1: heuvelstad kreeg $b, verwacht steeds 200"; fi
  if [ "$a" = 503 ]; then ok "$1: vlietdorp $keer keer 503, traagst ${traagst_a}s"; else nok "$1: vlietdorp kreeg $a, verwacht steeds 503"; fi
  if [ "$dienst" = ja ]; then ok "$1: de API bleef in dienst, zonder herstart"; else nok "$1: de API bleef niet in dienst: $dienst"; fi
}

geheim_uit() { k -n "$NS" get secret "$1" -o jsonpath="{.data.$2}" | base64 -d; }
beheertoken=$(keycloak_beheertoken "$(geheim_uit keycloak-beheer KEYCLOAK_ADMIN_USER)" "$(geheim_uit keycloak-beheer KEYCLOAK_ADMIN_PASSWORD)")
wachtwoord_voor() { # gemeente, gebruiker: een vers wachtwoord voor deze oefening
  local id wachtwoord
  id=$(kc "$KEYCLOAK/admin/realms/$1/users?exact=true&username=$2" | jq -r '.[0].id // empty')
  [ -n "$id" ] || fout "testgebruiker $2 ontbreekt in $1"
  wachtwoord=$(openssl rand -base64 12 | tr -d '/+=')
  kc -X PUT "$KEYCLOAK/admin/realms/$1/users/$id/reset-password" \
    -d "{\"type\":\"password\",\"value\":\"$wachtwoord\",\"temporary\":false}" >/dev/null || fout "wachtwoord zetten voor $2"
  echo "$wachtwoord"
}

echo "== Vooraf"
wachtwoord=$(wachtwoord_voor vlietdorp fatima)
log_in vlietdorp fatima "$wachtwoord"
wachtwoord=$(wachtwoord_voor heuvelstad iris)
log_in heuvelstad iris "$wachtwoord"
for gemeente in vlietdorp heuvelstad; do geeft "$gemeente" 200 || fout "vooraf geen 200 voor $gemeente"; done
stand=$(pod_stand)
[[ "$stand" =~ ^True\ [0-9]+$ ]] || fout "vooraf is de API niet gereed: $stand"
herstarts=${stand#* }
ok "beide gemeenten werken, de API is in dienst"

echo "== De database van vlietdorp is weg"
begin=$(nu)
sluit vlietdorp
wacht_tot "vlietdorp krijgt 503" 15 geeft vlietdorp 503
meet "uitval van vlietdorp" 30
open vlietdorp
wacht_tot "vlietdorp werkt weer" 15 geeft vlietdorp 200
wacht_tot "de log meldt het herstel" 15 log_meldt "$begin" 'vlietdorp: gereedheid: weer beschikbaar'
log=$(log_sinds "$begin")
if [ "$(grep -c 'vlietdorp: gereedheid: de database antwoordt niet' <<<"$log")" = 1 ] && ! grep -q 'heuvelstad:' <<<"$log"; then
  ok "de log meldt de uitval één keer, met de gemeente"
else
  nok "de log meldt de uitval niet precies één keer met alleen vlietdorp: $log"
fi

echo "== Het schema van vlietdorp loopt achter"
sql gemeente_vlietdorp "delete from kysely_migration where name = '${laatste%%|*}'"
wacht_tot "vlietdorp krijgt 503" 15 geeft vlietdorp 503
meet "schema van vlietdorp achter" 20
zet_migratie_terug
wacht_tot "vlietdorp werkt weer" 15 geeft vlietdorp 200

echo "== Elke database is weg"
begin=$(nu)
for gemeente in "${GEMEENTEN[@]}"; do sluit "$gemeente"; done
wacht_tot "de API gaat uit dienst" 45 api_is False
if [ "$(pod_stand)" = "False $herstarts" ]; then ok "zonder herstart: het proces zelf leeft"; else nok "de API is herstart: $(pod_stand)"; fi
for gemeente in "${GEMEENTEN[@]}"; do open "$gemeente"; done
wacht_tot "de API komt weer in dienst" 45 api_is True
for gemeente in vlietdorp heuvelstad; do wacht_tot "$gemeente werkt weer" 30 geeft "$gemeente" 200; done
if [ "$(log_sinds "$begin" | grep -c -- '-: gereedheid: geen enkele gemeente is te bedienen')" = 1 ]; then
  ok "de log meldt één keer dat geen enkele gemeente te bedienen is"
else
  nok "de log meldt niet precies één keer dat geen enkele gemeente te bedienen is: $(log_sinds "$begin")"
fi

echo
if [ "$fouten" -gt 0 ]; then echo "$fouten controle(s) mislukt."; exit 1; fi
echo "Uitval van een gemeente groen."
