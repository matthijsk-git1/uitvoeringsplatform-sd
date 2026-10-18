#!/bin/bash
# Oefent back-up en herstel van één gemeente in het lokale cluster (ADR-0021): een melding als
# merkteken, back-up, gegevensverlies nabootsen, herstel, en dan controleren dat
#   - het merkteken en alle meldingen terug zijn,
#   - de app-rol van de gemeente weer bij de tabellen kan (grants),
#   - de andere gemeenten niets gemerkt hebben.
# Meldt hoe lang het herstel duurde. Gebruik: bash scripts/cluster/oefen-herstel.sh [gemeente]
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

gemeente="${1:-vlietdorp}"
controleer_context
controleer_gemeente "$gemeente"
merkteken="OEFEN-HERSTEL-$(date +%Y%m%d%H%M%S)"

sql() { # database, SQL; als beheerrol
  in_postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -tAc "$2"' _ "$1" "$2"
}
tellingen() { # per gemeente: aantal meldingen en auditregels
  local g
  for g in $(sql beheer "select substr(datname, 10) from pg_database where datname like 'gemeente\_%' order by 1"); do
    echo "$g $(sql "gemeente_$g" "select (select count(*) from melding) || ' ' || (select count(*) from audit)")"
  done
}

echo "== Merkteken $merkteken in gemeente_$gemeente"
sql "gemeente_$gemeente" "insert into melding (id, meldingsdatum, toegewezen_aan, status, team)
  values ('$merkteken', current_date, null, 'nieuw', 'standaard')" >/dev/null
voor=$(tellingen)
echo "$voor" | sed 's/^/   /'

echo "== Back-up"
bestand=$(bash scripts/cluster/back-up.sh "$gemeente")
echo "   $bestand ($(wc -c <"$bestand" | tr -d ' ') bytes)"

echo "== Gegevensverlies nabootsen: alle meldingen van $gemeente weg"
sql "gemeente_$gemeente" "delete from melding" >/dev/null
[ "$(sql "gemeente_$gemeente" "select count(*) from melding")" = 0 ] || fout "meldingen niet weg"

echo "== Herstel"
begin=$(date +%s)
bash scripts/cluster/herstel.sh "$gemeente" "$bestand" | sed 's/^/   /'
duur=$(($(date +%s) - begin))

echo "== Controle"
[ "$(sql "gemeente_$gemeente" "select count(*) from melding where id = '$merkteken'")" = 1 ] ||
  fout "merkteken $merkteken niet terug"
na=$(tellingen)
[ "$voor" = "$na" ] || fout "tellingen na herstel wijken af:
voor:
$voor
na:
$na"
echo "   ok: merkteken terug; meldingen en auditregels per gemeente gelijk aan voor de back-up"
# Via de socket mag elke rol (pg_hba local trust); de grants bepalen of app_<gemeente> erbij kan.
in_postgres psql -v ON_ERROR_STOP=1 -U "app_$gemeente" -d "gemeente_$gemeente" -tAc \
  "select count(*) from melding" >/dev/null || fout "app_$gemeente kan na herstel niet bij melding"
echo "   ok: app_$gemeente kan weer bij de meldingen"

sql "gemeente_$gemeente" "delete from melding where id = '$merkteken'" >/dev/null
echo
echo "Herstel van gemeente_$gemeente geoefend; herstel duurde ${duur}s. Back-up: $bestand"
