#!/bin/bash
# Toetst zonder cluster dat het herstel geen auditregel verliest die de app tijdens het herstel schrijft
# (aanvulling ADR-0021, 2026-11-13). Met herstel-cli en de echte migraties, zoals herstel.sh (aanvulling
# 2026-11-14), op een wegwerpgemeente in een wegwerp-postgres (scripts/ci/herstel-proef.sh).
# Zo houdt de toets het herstel even vast: sessie C zet kysely_migration op slot in een open transactie. Het
# herstel zet de audit op slot en wacht dan bij het lezen van de stand op C, vóór het de auditregels apart zet.
# Dan schrijft sessie B een auditregel. Verwacht: B wacht op het herstel (pg_blocking_pids), en na het herstel
# staat de regel van B er. Zonder het slot op de audit schrijft B meteen, en faalt de toets.
# Vereist de gebouwde API (pnpm build) en de programma's van postgres (initdb, pg_ctl, psql, pg_dump,
# pg_restore; op Ubuntu in /usr/lib/postgresql/<versie>/bin).
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/ci/herstel-proef.sh

[ -f apps/api/dist/database/herstel-cli.js ] || proef_fout "geen apps/api/dist/database/herstel-cli.js; eerst pnpm build"
# Altijd een eigen wegwerp-postgres, ook als DB_HOST gezet is.
unset DB_HOST PG_COMMANDO
proef_wegwerp_postgres
map="$proef_map/toets"
mkdir "$map"
opruimen() {
  exec 3>&- 2>/dev/null || true
  proef_ruim_gemeente_op
  proef_wegwerp_stop
}
trap opruimen EXIT

proef_maak_gemeente
laatste=$(proef_migraties | tail -1)
proef_migreer_tot "$laatste"
sql_proef "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
  values ('$proef_gemeente', 'app', 'raadplegen', 'melding', 'M-1', 'voor de back-up')"
proef_back_up "$map/back-up.dump"
sql_proef "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
  values ('$proef_gemeente', 'app', 'raadplegen', 'melding', 'M-1', 'na de back-up')"

psql_proef() { # application_name, verdere argumenten van psql
  PGAPPNAME="$1" pg psql -X -q -t -A -v ON_ERROR_STOP=1 -d "gemeente_$proef_gemeente" "${@:2}"
}
wacht_op() { # omschrijving, SQL die 1 geeft als het zover is, pid die moet blijven lopen; hoogstens 15 seconden
  local i
  for i in $(seq 150); do
    [ "$(sql_proef "$2")" = 1 ] && return 0
    kill -0 "$3" 2>/dev/null || proef_fout "gestopt vóór $1"
    sleep 0.1
  done
  proef_fout "$1: niet binnen 15 seconden"
}

# Sessie C: kysely_migration op slot in een open transactie, via een fifo.
mkfifo "$map/c"
psql_proef herstel-toets-c -f - <"$map/c" >"$map/c.uit" 2>&1 &
sessie_c=$!
exec 3>"$map/c"
echo "begin; lock table kysely_migration in access exclusive mode;
  select set_config('application_name', 'herstel-toets-c-slot', false);" >&3
wacht_op "sessie C heeft het slot" "select count(*) from pg_stat_activity where application_name = 'herstel-toets-c-slot'" "$sessie_c"

# Sessie A: het herstel, met herstel-cli. Wacht tot A op C wacht: dan staat de audit al op slot (als het goed is).
proef_herstel "$map/back-up.dump" >"$map/a.uit" 2>&1 &
sessie_a=$!
wacht_op "het herstel wacht op sessie C" "select count(*) from pg_stat_activity a, pg_stat_activity c
  where c.application_name = 'herstel-toets-c-slot' and c.pid = any (pg_blocking_pids(a.pid))
    and a.application_name not like 'herstel-toets%'" "$sessie_a"

# Sessie B: de app schrijft een auditregel tijdens het herstel. Zonder de fifo (3>&-).
psql_proef herstel-toets-b -c "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
  values ('$proef_gemeente', 'app', 'raadplegen', 'melding', 'M-1', 'tijdens het herstel')" >"$map/b.uit" 2>&1 3>&- &
sessie_b=$!
b_wacht=nee
for i in $(seq 150); do
  kill -0 "$sessie_b" 2>/dev/null || break
  if [ "$(sql_proef "select count(*) from pg_stat_activity a, pg_stat_activity b
      where b.application_name = 'herstel-toets-b' and a.application_name not like 'herstel-toets%'
        and a.pid = any (pg_blocking_pids(b.pid))")" = 1 ]; then
    b_wacht=ja
    break
  fi
  sleep 0.1
done

# C stopt; het herstel gaat verder en daarna B.
echo "commit;" >&3
exec 3>&-
wait "$sessie_c" || proef_fout "sessie C: $(cat "$map/c.uit")"
wait "$sessie_a" || proef_fout "herstel: $(cat "$map/a.uit")"
wait "$sessie_b" || proef_fout "auditregel van de app: $(cat "$map/b.uit")"

fouten=0
geval() { # omschrijving, uitkomst, verwacht
  if [ "$2" = "$3" ]; then echo "ok: $1: $2"; else echo "FOUT: $1: $2, verwacht $3"; fouten=$((fouten + 1)); fi
}
geval "de auditregel van de app wacht op het herstel" "$b_wacht" ja
geval "de auditregel van tijdens het herstel staat er" \
  "$(sql_proef "select count(*) from audit where doel = 'tijdens het herstel'")" 1
geval "de auditregel van na de back-up staat er" "$(sql_proef "select count(*) from audit where doel = 'na de back-up'")" 1
geval "de auditregel van het herstel staat er" \
  "$(sql_proef "select count(*) from audit where handeling = 'herstel uit back-up.dump, stand $laatste'
    and doel = 'gegevens veiligstellen'")" 1
[ "$fouten" = 0 ] || exit 1
echo "Het herstel verliest geen auditregel die de app tijdens het herstel schrijft."
