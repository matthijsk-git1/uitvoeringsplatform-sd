#!/bin/bash
# Voegt databaserollen toe aan twee gevulde gemeenten (ADR-0050, optie 4A; AUD-105), met het gebouwde commando en de echte migraties:
#   1. alles is er al: niets te doen;
#   2. een rol die ontbreekt: een proef verandert niets, --voer-uit maakt haar, en de migratie geeft haar rechten;
#   3. de gegevens en de wachtwoorden die er al waren, blijven;
#   4. nog een keer: niets te doen;
#   5. een nieuwe rol komt alleen bij de eigen gemeente;
#   6. een rol zonder het recht om te verbinden krijgt het terug, met haar eigen wachtwoord;
#   7. een verkeerde opdracht, een ontbrekend wachtwoord of een gemeente zonder database: uitgang 1 of 2, en geen wachtwoord in de uitvoer.
# Altijd een eigen wegwerp-postgres. Vereist de gebouwde API (pnpm build) en de programma's van postgres (scripts/ci/herstel-proef.sh).
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/ci/herstel-proef.sh

[ -f apps/api/dist/database/rollen-cli.js ] || proef_fout "geen apps/api/dist/database/rollen-cli.js; eerst pnpm build"
unset DB_HOST PG_COMMANDO
proef_wegwerp_postgres
trap proef_wegwerp_stop EXIT

fouten=0
geval() { # omschrijving, uitkomst, verwacht
  if [ "$2" = "$3" ]; then echo "ok: $1"; else echo "FOUT: $1: ${2:-niets}, verwacht ${3:-niets}"; fouten=$((fouten + 1)); fi
}
rollen() { # verwachte uitgang, argumenten; zet $uitvoer
  local verwacht="$1" uitgang=0
  shift
  uitvoer=$(node apps/api/dist/database/rollen-cli.js "$@" 2>&1) || uitgang=$?
  geval "rollen $*: uitgang" "$uitgang" "$verwacht"
  if [ "$uitgang" != "$verwacht" ]; then echo "$uitvoer"; fi
}
telt() { grep -c -- "$1" <<<"$uitvoer" || true; } # hoeveel regels van de uitvoer dit bevatten
rol_met_wachtwoord() { sql_beheer postgres "select rolpassword from pg_authid where rolname = '$1'"; }
verbindt() { sql_beheer postgres "select has_database_privilege('$1', '$2', 'CONNECT')"; }

aantal=${#proef_rollen[@]}
for naam in noorddorp zuidstad; do
  proef_maak_gemeente "$naam"
  proef_migreer_tot "$(proef_migraties | tail -1)"
  sql_proef "insert into team (id, naam) values ('T-rollen', 'Een team in $naam')"
done
export GEMEENTEN=noorddorp,zuidstad

rollen 0
geval "alles is er al" "$(telt 'was er al')" "$((2 * aantal))"

# Een rol die er nog niet is, zoals bij een nieuwe rol op een oude database.
sql_beheer gemeente_noorddorp "drop owned by vernietiger_noorddorp"
sql_beheer postgres "revoke connect on database gemeente_noorddorp from vernietiger_noorddorp"
sql_beheer postgres "drop role vernietiger_noorddorp"
app_ervoor=$(rol_met_wachtwoord app_noorddorp)

rollen 0
geval "een proef noemt de rol" "$(telt 'vernietiger_noorddorp: rol ontbreekt')" 1
geval "een proef maakt haar niet" "$(rol_met_wachtwoord vernietiger_noorddorp)" ""

# Met een ander wachtwoord voor een rol die er al is: dat verandert niet.
APP_NOORDDORP_PASSWORD=iets-anders rollen 0 --voer-uit
geval "één rol toegevoegd" "$(telt 'toegevoegd')" 1
geval "de rol is er, met een versleuteld wachtwoord" "$(rol_met_wachtwoord vernietiger_noorddorp | cut -c1-13)" "SCRAM-SHA-256"
geval "het wachtwoord van een bestaande rol blijft" "$(rol_met_wachtwoord app_noorddorp)" "$app_ervoor"
geval "de gegevens staan er nog" "$(sql_beheer gemeente_noorddorp "select naam from team where id = 'T-rollen'")" "Een team in noorddorp"
geval "ze verbindt met de eigen gemeente" "$(verbindt vernietiger_noorddorp gemeente_noorddorp)" t
geval "en niet met de andere" "$(verbindt vernietiger_noorddorp gemeente_zuidstad)" f
geval "ze is geen beheerder" "$(sql_beheer postgres "select rolsuper or rolcreaterole or rolcreatedb or rolbypassrls from pg_roles where rolname = 'vernietiger_noorddorp'")" f
geval "zonder migratie heeft ze geen rechten" "$(sql_beheer gemeente_noorddorp "select has_table_privilege('vernietiger_noorddorp', 'melding', 'DELETE')")" f

rollen 0 --voer-uit
geval "een tweede keer is er niets te doen" "$(telt 'was er al')" "$((2 * aantal))"

sql_beheer postgres "revoke connect on database gemeente_zuidstad from kennisgever_zuidstad"
kennisgever_ervoor=$(rol_met_wachtwoord kennisgever_zuidstad)
rollen 0 --voer-uit
geval "het recht om te verbinden komt terug" "$(telt 'kennisgever_zuidstad: recht om te verbinden toegevoegd')-$(verbindt kennisgever_zuidstad gemeente_zuidstad)" 1-t
geval "met haar eigen wachtwoord" "$(rol_met_wachtwoord kennisgever_zuidstad)" "$kennisgever_ervoor"

rollen 2 --voeruit
rollen 2 --voer-uit --voer-uit
KENNISGEVER_ZUIDSTAD_PASSWORD="" rollen 1 --voer-uit
geval "noemt de variabele die ontbreekt" "$(telt KENNISGEVER_ZUIDSTAD_PASSWORD)" 1

# Een gemeente zonder database houdt de andere niet op.
for rol in "${proef_rollen[@]}"; do export "$(proef_wachtwoordvariabele "$rol" nergens)=geheim-van-nergens"; done
GEMEENTEN=nergens,zuidstad rollen 1 --voer-uit
geval "de andere gemeente gaat door" "$(telt 'zuidstad: was er al')" "$aantal"
geval "geen wachtwoord in de uitvoer" "$(telt geheim-van-nergens)" 0

if [ "$fouten" -gt 0 ]; then echo "$fouten fout(en)"; exit 1; fi
echo "Rollen toevoegen aan een gevulde database: alles in orde."
