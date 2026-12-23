# Gedeeld door scripts/ci/test-herstel-audit.sh en scripts/ci/test-herstel-schema.sh: een wegwerpgemeente met de
# rollen zoals in infra/compose/init/01-gemeenten.sh, migreren met migreer-cli, back-up zoals back-up.sh en herstel
# met herstel-cli zoals herstel.sh (ADR-0021, aanvulling 2026-11-14). Alleen synthetische data.
# Vereist de gebouwde API (apps/api/dist) en node.
#
# Waar postgres draait:
#   - PG_COMMANDO gezet (bijvoorbeeld "docker compose ... exec -T postgres"): psql, pg_dump en pg_restore draaien
#     daarin, via de socket. node verbindt met DB_HOST en DB_PORT. Zo in de job omgeving.
#   - anders start proef_wegwerp_postgres een postgres in een tijdelijke map, alleen via een socket. Vereist de
#     programma's van postgres (initdb, pg_ctl, psql, pg_dump, pg_restore; op Ubuntu in
#     /usr/lib/postgresql/<versie>/bin).
# shellcheck shell=bash

proef_fout() { echo "FOUT: $1" >&2; exit 1; }
proef_bin=""
proef_map=""

proef_wegwerp_postgres() {
  local initdb
  initdb=$(command -v initdb || true)
  if [ -z "$initdb" ]; then
    for kandidaat in /usr/lib/postgresql/*/bin/initdb; do [ -x "$kandidaat" ] && initdb=$kandidaat; done
  fi
  [ -n "$initdb" ] || proef_fout "initdb niet gevonden; installeer postgres (Ubuntu: apt-get install postgresql)"
  proef_bin=$(dirname "$initdb")
  local tmp="${TMPDIR:-/tmp}"
  proef_map=$(mktemp -d "${tmp%/}/pg-herstel-proef.XXXXXX")
  # initdb en postgres weigeren root; als root draaien ze als de gebruiker postgres.
  if [ "$(id -u)" = 0 ]; then chown postgres "$proef_map"; fi
  proef_als_server "$proef_bin/initdb" -D "$proef_map/data" -A trust -U toets -E UTF8 --no-sync >/dev/null ||
    proef_fout "initdb in $proef_map"
  proef_als_server "$proef_bin/pg_ctl" -D "$proef_map/data" -l "$proef_map/data/log" -w \
    -o "-k $proef_map -c listen_addresses='' -c fsync=off" start >/dev/null || proef_fout "postgres starten"
  export DB_HOST="$proef_map" DB_PORT=5432 POSTGRES_ADMIN_USER=toets POSTGRES_ADMIN_PASSWORD=ongebruikt
  PG_COMMANDO=""
}
proef_als_server() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
# Stopt de wegwerp-postgres met pg_ctl in de eigen map; nooit iets anders.
proef_wegwerp_stop() {
  [ -n "$proef_map" ] || return 0
  proef_als_server "$proef_bin/pg_ctl" -D "$proef_map/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$proef_map"
}

pg() { # programma, argumenten; als beheerrol
  if [ -n "${PG_COMMANDO:-}" ]; then
    # shellcheck disable=SC2086 # PG_COMMANDO is een commando met argumenten
    $PG_COMMANDO "$1" -U "$POSTGRES_ADMIN_USER" "${@:2}"
  else
    PGPASSWORD="$POSTGRES_ADMIN_PASSWORD" "${proef_bin:+$proef_bin/}$1" -h "$DB_HOST" -p "$DB_PORT" \
      -U "$POSTGRES_ADMIN_USER" "${@:2}"
  fi
}
sql_beheer() { pg psql -X -q -t -A -v ON_ERROR_STOP=1 -d "$1" -c "$2"; } # database, SQL
sql_proef() { sql_beheer "gemeente_$proef_gemeente" "$1"; }

proef_willekeurig() { od -An -N8 -tx1 /dev/urandom | tr -d ' \n'; }

# Een wegwerpgemeente herstelproef_<willekeurig>: database gemeente_<naam>, rollen app_<naam>, kennisgever_<naam>,
# teambeheer_<naam> (migratie 0027), ketenverzender_<naam> (migratie 0032) en vernietiger_<naam> (migratie 0038)
# met een wegwerpwachtwoord. De migraties leiden de rollen af uit current_database(); een andere databasenaam kan
# dus niet. Zet $proef_gemeente en de omgeving voor node (GEMEENTEN, APP_<NAAM>_PASSWORD en
# KENNISGEVER_<NAAM>_PASSWORD, TEAMBEHEER_<NAAM>_PASSWORD). Een vaste naam alleen in een eigen wegwerp-postgres.
proef_maak_gemeente() { # [naam]
  proef_gemeente="${1:-herstelproef_$(proef_willekeurig)}"
  local wachtwoord groot
  wachtwoord=$(proef_willekeurig)
  groot=$(echo "$proef_gemeente" | tr '[:lower:]' '[:upper:]')
  pg psql -X -q -v ON_ERROR_STOP=1 -d postgres \
    -c "create role app_$proef_gemeente login password '$wachtwoord'" \
    -c "create role kennisgever_$proef_gemeente login password '$wachtwoord'" \
    -c "create role teambeheer_$proef_gemeente login password '$wachtwoord'" \
    -c "create role ketenverzender_$proef_gemeente login password '$wachtwoord'" \
    -c "create role vernietiger_$proef_gemeente login password '$wachtwoord'" \
    -c "create database gemeente_$proef_gemeente" \
    -c "revoke all on database gemeente_$proef_gemeente from public" \
    -c "grant connect on database gemeente_$proef_gemeente to app_$proef_gemeente, kennisgever_$proef_gemeente, teambeheer_$proef_gemeente, ketenverzender_$proef_gemeente, vernietiger_$proef_gemeente" ||
    proef_fout "wegwerpgemeente maken"
  export GEMEENTEN="$proef_gemeente" "APP_${groot}_PASSWORD=$wachtwoord" "KENNISGEVER_${groot}_PASSWORD=$wachtwoord" \
    "TEAMBEHEER_${groot}_PASSWORD=$wachtwoord"
}
proef_ruim_gemeente_op() {
  [ -n "${proef_gemeente:-}" ] || return 0
  pg psql -X -q -d postgres -c "drop database if exists gemeente_$proef_gemeente with (force)" \
    -c "drop role if exists app_$proef_gemeente" -c "drop role if exists kennisgever_$proef_gemeente" \
    -c "drop role if exists teambeheer_$proef_gemeente" \
    -c "drop role if exists ketenverzender_$proef_gemeente" \
    -c "drop role if exists vernietiger_$proef_gemeente" >/dev/null 2>&1 || true
  proef_gemeente=""
}

proef_migraties() { # alle namen, op volgorde
  node --input-type=module -e "const { migraties } = await import(process.argv[1]);
    console.log(Object.keys(await migraties.getMigrations()).sort().join('\n'))" \
    "$PWD/apps/api/dist/database/migraties/index.js"
}
proef_migreer_tot() { node apps/api/dist/database/migreer-cli.js --tot "$1" >/dev/null || proef_fout "migreren tot $1"; }
proef_stand() { sql_proef "select max(name) from kysely_migration"; }

# Zoals back-up.sh: eigen formaat, met inserts (node-pg kan geen COPY) en hetzelfde aantal rijen per INSERT.
proef_rijen=$(grep -o -- '--rows-per-insert=[0-9]*' scripts/cluster/back-up.sh)
proef_back_up() { # bestand
  pg pg_dump -Fc --inserts "$proef_rijen" -d "gemeente_$proef_gemeente" >"$1" || proef_fout "pg_dump"
}
# Zoals herstel.sh: de SQL van pg_restore via een pipe naar herstel-cli. Geeft de uitvoer van herstel-cli.
proef_herstel() { # bestand, extra argumenten van herstel-cli
  pg pg_restore -f - <"$1" | node apps/api/dist/database/herstel-cli.js "$proef_gemeente" "$(basename "$1")" "${@:2}" 2>&1
}
# Het schema zoals pg_dump het ziet, zonder de regels \restrict en \unrestrict (die verschillen per run). Per regel
# met platteGroepering uit herstel.ts: na een herstel schrijft postgres `((a AND b) AND c)` als `(a AND b AND c)`.
proef_schema() {
  pg pg_dump -s -d "gemeente_$proef_gemeente" | grep -Ev '^\\(un)?restrict ' | node --input-type=module -e "
    const { platteGroepering } = await import(process.argv[1]);
    const delen = [];
    for await (const d of process.stdin) delen.push(d);
    process.stdout.write(Buffer.concat(delen).toString('utf8').split('\\n').map(platteGroepering).join('\\n'));" \
    "$PWD/apps/api/dist/database/herstel.js" | sha256sum | cut -d' ' -f1
}
