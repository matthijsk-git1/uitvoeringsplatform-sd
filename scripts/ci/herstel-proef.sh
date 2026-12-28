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

# De rollen per gemeente, uit dezelfde lijst als het init-script (ADR-0050). Zonder mapfile en ^^: bash 3.2 op macOS (ADR-0021).
proef_rollen=()
while read -r rol; do proef_rollen+=("$rol"); done <"$(dirname "${BASH_SOURCE[0]}")/../../infra/compose/init/rollen-per-gemeente.txt"
unset rol
proef_wachtwoordvariabele() { echo "$1_$2_PASSWORD" | tr '[:lower:]' '[:upper:]'; } # rol, gemeente

# Een wegwerpgemeente herstelproef_<willekeurig>: database gemeente_<naam> en per rol uit de lijst <rol>_<naam>, met een
# wegwerpwachtwoord. De migraties leiden de rollen af uit current_database(); een andere databasenaam kan dus niet. Zet $proef_gemeente en de
# omgeving voor node (GEMEENTEN en per rol <ROL>_<NAAM>_PASSWORD). Een vaste naam alleen in een eigen wegwerp-postgres.
proef_maak_gemeente() { # [naam]
  proef_gemeente="${1:-herstelproef_$(proef_willekeurig)}"
  local wachtwoord rol opdrachten
  wachtwoord=$(proef_willekeurig)
  opdrachten=(-c "create database gemeente_$proef_gemeente" -c "revoke all on database gemeente_$proef_gemeente from public")
  for rol in "${proef_rollen[@]}"; do
    opdrachten+=(-c "create role ${rol}_$proef_gemeente login password '$wachtwoord'"
      -c "grant connect on database gemeente_$proef_gemeente to ${rol}_$proef_gemeente")
    export "$(proef_wachtwoordvariabele "$rol" "$proef_gemeente")=$wachtwoord"
  done
  pg psql -X -q -v ON_ERROR_STOP=1 -d postgres "${opdrachten[@]}" || proef_fout "wegwerpgemeente maken"
  export GEMEENTEN="$proef_gemeente"
}
proef_ruim_gemeente_op() {
  [ -n "${proef_gemeente:-}" ] || return 0
  local rol opdrachten=(-c "drop database if exists gemeente_$proef_gemeente with (force)")
  for rol in "${proef_rollen[@]}"; do opdrachten+=(-c "drop role if exists ${rol}_$proef_gemeente"); done
  pg psql -X -q -d postgres "${opdrachten[@]}" >/dev/null 2>&1 || true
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

# De geheugenlimiet van de herstelpod, uit infra/k8s/base/platform/migratie.yaml, waar de pod hem ook vandaan heeft. Alleen meten zegt
# weinig: zonder limiet neemt Node op een grote machine meer dan het nodig heeft (LES-0027). Daarom een echte limiet, alleen voor
# herstel-cli: een eigen cgroup (v1, als root) of systemd-run (cgroup v2, met sudo zonder wachtwoord). In CI is dat verplicht; elders (macOS)
# mag het ook alleen gemeten. Zet $proef_limiet (MiB) en $proef_afdwingen. Ruim op met proef_limiet_weg.
proef_limiet=""
proef_afdwingen=""
proef_cgroup=""
proef_geheugenlimiet() {
  proef_limiet=$(sed -n '/limits:/,/memory:/s/^ *memory: \([0-9]*\)Mi$/\1/p' infra/k8s/base/platform/migratie.yaml)
  [[ "$proef_limiet" =~ ^[0-9]+$ ]] || proef_fout "geen geheugenlimiet in MiB in infra/k8s/base/platform/migratie.yaml"
  proef_systemd=(sudo -n --preserve-env systemd-run --quiet --scope --uid="$(id -u)" --gid="$(id -g)"
    -p "MemoryMax=${proef_limiet}M" -p MemorySwapMax=0 --)
  if [ "$(id -u)" = 0 ] && [ -f /sys/fs/cgroup/memory/memory.limit_in_bytes ] &&
    mkdir "/sys/fs/cgroup/memory/herstel-proef-$$" 2>/dev/null; then
    proef_cgroup="/sys/fs/cgroup/memory/herstel-proef-$$"
    echo $((proef_limiet * 1024 * 1024)) >"$proef_cgroup/memory.limit_in_bytes"
    proef_afdwingen="cgroup v1"
  elif [ -f /sys/fs/cgroup/cgroup.controllers ] && "${proef_systemd[@]}" true 2>/dev/null; then
    proef_afdwingen="systemd-run"
  else
    [ -z "${CI:-}" ] || proef_fout "geen manier om de geheugenlimiet af te dwingen; in CI is dat verplicht"
    proef_afdwingen="niet, alleen gemeten"
  fi
}
proef_limiet_weg() { [ -z "$proef_cgroup" ] || rmdir "$proef_cgroup" 2>/dev/null || true; }
# herstel-cli onder de limiet, met de SQL op stdin. Zet het piekgebruik van het proces (KiB) als laatste regel in de uitvoer.
proef_piek_js="data:text/javascript,process.on('exit',()=>process.stdout.write('piek '+process.resourceUsage().maxRSS+'\n'))"
proef_herstel_onder_limiet() { # naam van de back-up
  local commando
  commando=("$(command -v node)" "--import=$proef_piek_js" apps/api/dist/database/herstel-cli.js "$proef_gemeente" "$1")
  case "$proef_afdwingen" in
    "cgroup v1") bash -c 'echo $$ >"$1/cgroup.procs"; exec "${@:2}"' _ "$proef_cgroup" "${commando[@]}" ;;
    systemd-run) "${proef_systemd[@]}" "${commando[@]}" ;;
    *) "${commando[@]}" ;;
  esac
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
