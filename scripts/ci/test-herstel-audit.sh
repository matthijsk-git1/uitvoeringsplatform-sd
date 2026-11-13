#!/bin/bash
# Toetst zonder cluster dat herstel.sh geen auditregel verliest die de app tijdens het herstel schrijft
# (aanvulling ADR-0021, 2026-11-13). Draait de SQL uit scripts/cluster/herstel-sql.sh zoals herstel.sh:
# voor, de uitvoer van pg_restore --clean en na, in één psql met --single-transaction. Een tweede sessie
# schrijft een auditregel nadat de auditregels apart staan en vóór pg_restore de tabel weggooit.
# Verwacht: die insert wacht op het herstel (pg_blocking_pids) en de regel staat er daarna.
# Een wegwerp-postgres in een tijdelijke map, alleen via een socket. Vereist de programma's van postgres
# (initdb, pg_ctl, psql, pg_dump, pg_restore; op Ubuntu in /usr/lib/postgresql/<versie>/bin).
# HERSTEL_SQL=<bestand> toetst een andere versie van herstel-sql.sh, bijvoorbeeld de oude.
set -euo pipefail
cd "$(dirname "$0")/../.."
. "${HERSTEL_SQL:-scripts/cluster/herstel-sql.sh}"

fout() { echo "FOUT: $1" >&2; exit 1; }
initdb=$(command -v initdb || true)
if [ -z "$initdb" ]; then
  for kandidaat in /usr/lib/postgresql/*/bin/initdb; do [ -x "$kandidaat" ] && initdb=$kandidaat; done
fi
[ -n "$initdb" ] || fout "initdb niet gevonden; installeer postgres (Ubuntu: apt-get install postgresql)"
bin=$(dirname "$initdb")

tmp="${TMPDIR:-/tmp}"
map=$(mktemp -d "${tmp%/}/herstel-audit.XXXXXX")
# initdb en postgres weigeren root; als root draaien ze als de gebruiker postgres.
als_server() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
if [ "$(id -u)" = 0 ]; then chown postgres "$map"; fi
opruimen() {
  exec 3>&- 2>/dev/null || true
  als_server "$bin/pg_ctl" -D "$map/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$map"
}
trap opruimen EXIT

als_server "$bin/initdb" -D "$map/data" -A trust -U toets -E UTF8 --no-sync >/dev/null ||
  fout "initdb in $map"
als_server "$bin/pg_ctl" -D "$map/data" -l "$map/data/log" -w \
  -o "-k $map -c listen_addresses='' -c fsync=off" start >/dev/null || fout "postgres starten"
export PGHOST="$map" PGUSER=toets PGDATABASE=gemeente_toets
"$bin/createdb" gemeente_toets
sql() { "$bin/psql" -X -q -t -A -v ON_ERROR_STOP=1 -c "$1"; }

# Een audit zoals in de app (migratie 0001, 0006 en 0019), en een melding.
sql "create table audit (id bigserial primary key, tijdstip timestamptz not null default now(),
    gemeente text not null, actor text not null, handeling text not null, objecttype text not null,
    object_id text not null, doel text not null, actortype text not null default 'gebruiker'
    constraint audit_actortype_geldig check (actortype in ('gebruiker', 'systeem', 'inlog')));
  create table melding (id text primary key);
  insert into melding values ('M-1');
  insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
    values ('toets', 'app', 'raadplegen', 'melding', 'M-1', 'voor de back-up')"
"$bin/pg_dump" -Fc >"$map/back-up.dump"
sql "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
  values ('toets', 'app', 'raadplegen', 'melding', 'M-1', 'na de back-up')"
"$bin/pg_restore" --clean --if-exists -f "$map/herstel.sql" "$map/back-up.dump"

# Sessie A: het herstel, met de SQL via een fifo, zodat de toets kan wachten tussen voor en de rest.
# Na voor zet A een andere application_name; die ziet de toets in pg_stat_activity.
mkfifo "$map/a"
PGAPPNAME=herstel-toets-a "$bin/psql" -X -q -t -A -v ON_ERROR_STOP=1 --single-transaction -f - \
  <"$map/a" >"$map/a.uit" 2>&1 &
sessie_a=$!
exec 3>"$map/a"
{ herstel_sql_voor; echo "select set_config('application_name', 'herstel-toets-a-voor-klaar', false);"; } >&3

wacht_op() { # omschrijving, SQL die 1 geeft als het zover is; hoogstens 15 seconden
  local i
  for i in $(seq 150); do
    [ "$(sql "$2")" = 1 ] && return 0
    kill -0 "$sessie_a" 2>/dev/null || fout "het herstel stopte voor $1: $(cat "$map/a.uit")"
    sleep 0.1
  done
  fout "$1: niet binnen 15 seconden"
}
wacht_op "de auditregels apart staan" \
  "select count(*) from pg_stat_activity where application_name = 'herstel-toets-a-voor-klaar'"

# Sessie B: de app schrijft een auditregel tijdens het herstel. Zonder de fifo (3>&-): anders ziet A
# nooit het einde van de invoer.
PGAPPNAME=herstel-toets-b "$bin/psql" -X -q -v ON_ERROR_STOP=1 -c "insert into audit
  (gemeente, actor, handeling, objecttype, object_id, doel)
  values ('toets', 'app', 'raadplegen', 'melding', 'M-1', 'tijdens het herstel')" >"$map/b.uit" 2>&1 3>&- &
sessie_b=$!
b_wacht=nee
for i in $(seq 150); do
  if ! kill -0 "$sessie_b" 2>/dev/null; then break; fi
  if [ "$(sql "select count(*) from pg_stat_activity b, pg_stat_activity a
      where b.application_name = 'herstel-toets-b' and a.application_name = 'herstel-toets-a-voor-klaar'
        and a.pid = any (pg_blocking_pids(b.pid))")" = 1 ]; then
    b_wacht=ja
    break
  fi
  sleep 0.1
done
[ "$i" -lt 150 ] || fout "de auditregel van de app wacht niet op het herstel en is niet klaar na 15 seconden"

# De rest van het herstel: de uitvoer van pg_restore en na; psql sluit de transactie bij het einde.
{ cat "$map/herstel.sql"; herstel_sql_na toets back-up.dump; } >&3
exec 3>&-
wait "$sessie_a" || fout "herstel: $(cat "$map/a.uit")"
wait "$sessie_b" || fout "auditregel van de app: $(cat "$map/b.uit")"

fouten=0
geval() { # omschrijving, uitkomst, verwacht
  if [ "$2" = "$3" ]; then echo "ok: $1: $2"; else echo "FOUT: $1: $2, verwacht $3"; fouten=$((fouten + 1)); fi
}
geval "de auditregel van de app wacht op het herstel" "$b_wacht" ja
geval "de auditregel van tijdens het herstel staat er" \
  "$(sql "select count(*) from audit where doel = 'tijdens het herstel'")" 1
geval "de auditregel van na de back-up staat er" "$(sql "select count(*) from audit where doel = 'na de back-up'")" 1
geval "de auditregel van het herstel staat er" \
  "$(sql "select count(*) from audit where doel = 'herstel uit back-up.dump'")" 1
[ "$fouten" = 0 ] || exit 1
echo "Het herstel verliest geen auditregel die de app tijdens het herstel schrijft."
