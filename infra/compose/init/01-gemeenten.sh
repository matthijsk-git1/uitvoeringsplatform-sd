#!/bin/bash
# Maakt per fictieve gemeente een eigen database, en per rol uit `rollen-per-gemeente.txt` een databaserol die alleen bij die
# database kan (ADR-0003, ADR-0012). De database is eigendom van de beheerrol; elke rol krijgt hier alleen CONNECT, en verder wat de
# migraties haar geven. Het wachtwoord staat in <ROL>_<GEMEENTE>_PASSWORD. Draait eenmalig bij een leeg volume; op een gevulde database voegt
# het commando `rollen` van de API een nieuwe rol toe (ADR-0050).
set -euo pipefail

mapfile -t rollen <"$(dirname "${BASH_SOURCE[0]}")/rollen-per-gemeente.txt"

maak_gemeente() { # naam
  local naam="$1" rol variabele
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname beheer -v naam="$naam" <<-'SQL'
	SELECT format('CREATE DATABASE %I', 'gemeente_' || :'naam') \gexec
	SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', 'gemeente_' || :'naam') \gexec
	SQL
  for rol in "${rollen[@]}"; do
    variabele="${rol^^}_${naam^^}_PASSWORD"
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname beheer \
      -v naam="$naam" -v rol="${rol}_$naam" -v wachtwoord="${!variabele:?ontbreekt}" <<-'SQL'
	SELECT format('CREATE ROLE %I LOGIN PASSWORD %L', :'rol', :'wachtwoord') \gexec
	SELECT format('GRANT CONNECT ON DATABASE %I TO %I', 'gemeente_' || :'naam', :'rol') \gexec
	SQL
  done
}

maak_gemeente vlietdorp
maak_gemeente heuvelstad

# Standaard mag iedere rol verbinden met de beheer- en systeemdatabases; dicht die ook,
# zodat een gemeente-rol alleen nog bij de eigen database kan.
for db in beheer postgres template1; do
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname beheer \
    -c "REVOKE ALL ON DATABASE $db FROM PUBLIC"
done
