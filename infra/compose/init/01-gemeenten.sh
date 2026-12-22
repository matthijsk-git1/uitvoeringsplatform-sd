#!/bin/bash
# Maakt per fictieve gemeente een eigen database en een eigen rol die alleen bij die
# database kan (ADR-0003). De database is eigendom van de beheerrol; de app-rol krijgt alleen
# CONNECT en de grants uit de migraties (ADR-0012). Zo ook de rol van de kennisgever, met nog
# minder grants (ADR-0031), de rol teambeheer van de beheerroutes (ADR-0035, migratie 0027) en de rol van de
# ketenverzender (ADR-0038, migratie 0032), en de rol vernietiger van het beheercommando dat vernietigt (ADR-0041,
# optie 3A; migratie 0038). Draait eenmalig bij een leeg volume.
set -euo pipefail

maak_gemeente() {
  local naam="$1" wachtwoord="$2" kennisgever="$3" teambeheer="$4" ketenverzender="$5" vernietiger="$6"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname beheer \
    -v naam="$naam" -v wachtwoord="$wachtwoord" -v kennisgever="$kennisgever" -v teambeheer="$teambeheer" \
    -v ketenverzender="$ketenverzender" -v vernietiger="$vernietiger" <<-'SQL'
	SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', 'app_' || :'naam', :'wachtwoord') \gexec
	SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', 'kennisgever_' || :'naam', :'kennisgever') \gexec
	SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', 'teambeheer_' || :'naam', :'teambeheer') \gexec
	SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', 'ketenverzender_' || :'naam', :'ketenverzender') \gexec
	SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', 'vernietiger_' || :'naam', :'vernietiger') \gexec
	SELECT format('CREATE DATABASE %I', 'gemeente_' || :'naam') \gexec
	SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', 'gemeente_' || :'naam') \gexec
	SELECT format('GRANT CONNECT ON DATABASE %I TO %I', 'gemeente_' || :'naam', 'app_' || :'naam') \gexec
	SELECT format('GRANT CONNECT ON DATABASE %I TO %I', 'gemeente_' || :'naam', 'kennisgever_' || :'naam') \gexec
	SELECT format('GRANT CONNECT ON DATABASE %I TO %I', 'gemeente_' || :'naam', 'teambeheer_' || :'naam') \gexec
	SELECT format('GRANT CONNECT ON DATABASE %I TO %I', 'gemeente_' || :'naam', 'ketenverzender_' || :'naam') \gexec
	SELECT format('GRANT CONNECT ON DATABASE %I TO %I', 'gemeente_' || :'naam', 'vernietiger_' || :'naam') \gexec
	SQL
}

maak_gemeente vlietdorp "$APP_VLIETDORP_PASSWORD" "$KENNISGEVER_VLIETDORP_PASSWORD" "$TEAMBEHEER_VLIETDORP_PASSWORD" \
  "$KETENVERZENDER_VLIETDORP_PASSWORD" "$VERNIETIGER_VLIETDORP_PASSWORD"
maak_gemeente heuvelstad "$APP_HEUVELSTAD_PASSWORD" "$KENNISGEVER_HEUVELSTAD_PASSWORD" "$TEAMBEHEER_HEUVELSTAD_PASSWORD" \
  "$KETENVERZENDER_HEUVELSTAD_PASSWORD" "$VERNIETIGER_HEUVELSTAD_PASSWORD"

# Standaard mag iedere rol verbinden met de beheer- en systeemdatabases; dicht die ook,
# zodat een gemeente-rol alleen nog bij de eigen database kan.
for db in beheer postgres template1; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname beheer \
    -c "REVOKE ALL ON DATABASE $db FROM PUBLIC"
done
