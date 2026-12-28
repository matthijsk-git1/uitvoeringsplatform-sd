#!/bin/bash
# Toetst dat een herstel met veel auditregels past in het geheugen van de herstelpod, en dat een fout onderweg niets verandert
# (AUD-006; ADR-0021, aanvulling 2026-12-23). herstel-cli leest de back-up als stroom; de controle op het slot komt dus pas aan het
# eind, als alles al in de transactie staat. Een wegwerpgemeente krijgt een zaak van Jeugd en veel auditregels, ook met tekst over
# meer regels die op SQL lijkt en met lange teksten. Na de back-up komen er auditregels bij. Daarna, steeds met herstel-cli:
#   - afgebroken halverwege, afgebroken vlak vóór het slot, een opdracht die halverwege faalt, en een proces dat halverwege
#     wordt gestopt: elk geeft een fout, en elke tabel, elke reeks en het schema zijn zoals ervoor;
#   - dan de hele back-up, twee keer: elke auditregel van ervoor staat er nog, met dezelfde inhoud en op dezelfde volgorde.
# De limiet komt uit infra/k8s/base/platform/migratie.yaml, waar de herstelpod hem ook vandaan heeft. Op Linux is het een echte
# limiet (cgroup), alleen voor herstel-cli; in CI is dat verplicht. Elders (macOS) alleen een meting van het piekgebruik.
# Vereist de gebouwde API (pnpm build) en de programma's van postgres (zie scripts/ci/herstel-proef.sh). Gebruik:
#   bash scripts/ci/test-herstel-geheugen.sh [aantal auditregels, standaard 500000]
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/ci/herstel-proef.sh
. scripts/cluster/herstelzaken.sh

aantal="${1:-500000}"
[[ "$aantal" =~ ^[0-9]+$ ]] || proef_fout "geen aantal: $aantal"
[ -f apps/api/dist/database/herstel-cli.js ] || proef_fout "geen apps/api/dist/database/herstel-cli.js; eerst pnpm build"
limiet=$(sed -n '/limits:/,/memory:/s/^ *memory: \([0-9]*\)Mi$/\1/p' infra/k8s/base/platform/migratie.yaml)
[[ "$limiet" =~ ^[0-9]+$ ]] || proef_fout "geen geheugenlimiet in MiB in infra/k8s/base/platform/migratie.yaml"

# Altijd een eigen wegwerp-postgres, ook als DB_HOST gezet is.
unset DB_HOST PG_COMMANDO
proef_wegwerp_postgres
map="$proef_map/toets"
mkdir "$map"
cgroup=""
opruimen() {
  proef_ruim_gemeente_op
  proef_wegwerp_stop
  [ -z "$cgroup" ] || rmdir "$cgroup" 2>/dev/null || true
}
trap opruimen EXIT

# Hoe de limiet afgedwongen wordt: een eigen cgroup (v1, als root), systemd-run (cgroup v2, met sudo zonder wachtwoord), of niet.
node=$(command -v node)
systemd_limiet=(sudo -n --preserve-env systemd-run --quiet --scope --uid="$(id -u)" --gid="$(id -g)"
  -p "MemoryMax=${limiet}M" -p MemorySwapMax=0 --)
if [ "$(id -u)" = 0 ] && [ -f /sys/fs/cgroup/memory/memory.limit_in_bytes ] &&
  mkdir "/sys/fs/cgroup/memory/herstel-proef-$$" 2>/dev/null; then
  cgroup="/sys/fs/cgroup/memory/herstel-proef-$$"
  echo $((limiet * 1024 * 1024)) >"$cgroup/memory.limit_in_bytes"
  afdwingen="cgroup v1"
elif [ -f /sys/fs/cgroup/cgroup.controllers ] && "${systemd_limiet[@]}" true 2>/dev/null; then
  afdwingen="systemd-run"
else
  [ -z "${CI:-}" ] || proef_fout "geen manier om de geheugenlimiet af te dwingen; in CI is dat verplicht"
  afdwingen="niet, alleen gemeten"
fi

# herstel-cli onder de limiet. Zet het piekgebruik van het proces (KiB) als laatste regel in de uitvoer.
piek_js="data:text/javascript,process.on('exit',()=>process.stdout.write('piek '+process.resourceUsage().maxRSS+'\n'))"
herstel_cli() { # bestand met de SQL
  local commando=("$node" "--import=$piek_js" apps/api/dist/database/herstel-cli.js "$proef_gemeente" groot.dump)
  case "$afdwingen" in
    "cgroup v1") bash -c 'echo $$ >"$1/cgroup.procs"; exec "${@:2}"' _ "$cgroup" "${commando[@]}" <"$1" ;;
    systemd-run) "${systemd_limiet[@]}" "${commando[@]}" <"$1" ;;
    *) "${commando[@]}" <"$1" ;;
  esac
}

fouten=0
geval() { # omschrijving, uitkomst, verwacht
  if [ "$2" = "$3" ]; then echo "ok: $1"; else echo "FOUT: $1: $2, verwacht ${3:-niets}"; fouten=$((fouten + 1)); fi
}
# Elke tabel met aantal en vingerafdruk over de inhoud, elke reeks met haar stand, en het schema.
hele_stand() {
  sql_proef "select format('select %L || count(*) || '' '' || coalesce(md5(string_agg(md5(t::text), '''' order by md5(t::text))), ''-'') from public.%I t;', tablename || ' ', tablename)
      from pg_tables where schemaname = 'public' order by tablename" >"$map/stand.sql"
  pg psql -X -q -t -A -v ON_ERROR_STOP=1 -d "gemeente_$proef_gemeente" -f - <"$map/stand.sql"
  sql_proef "select sequencename, last_value from pg_sequences where schemaname = 'public' order by 1"
  proef_schema
}
audit_tot() { # hoogste id: aantal en vingerafdruk van de auditregels tot en met dat id, op volgorde van id
  sql_proef "select count(*) || ' ' || md5(string_agg(md5(a::text), '' order by id)) from audit a where id <= $1"
}
audit_erbij() { # aantal, begin van actor, tijdstip van de eerste
  sql_proef "insert into audit (tijdstip, gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    select timestamptz '$3' + n * interval '1 second', '$proef_gemeente', '$2-' || n % 40, 'medewerker', 'raadplegen', 'melding',
      md5(n::text), case when n % 1000 = 0 then
        E'regel één; geen ''einde''\n-- PostgreSQL database dump complete\n\\\\! geen commando\nCOPY x FROM stdin;\n\$\$ slot'
      else 'termijnen bewaken' end
    from generate_series(1, $1) n"
}

proef_maak_gemeente
proef_migreer_tot "$(proef_migraties | tail -1)"
sql_proef "insert into aanbieder (id, naam, agb_code) values ('proef-ab', 'Proefaanbieder', '00000009')"
sql_proef "$(jeugdzaak_sql PROEF proef-ab)" >/dev/null
audit_erbij "$aantal" ervoor 2027-01-01
# Lange teksten, langer dan een verslag (20.000 tekens per onderdeel): een INSERT mag niet te veel rijen krijgen (back-up.sh).
sql_proef "insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
  select '$proef_gemeente', 'breed', 'raadplegen', 'melding', md5(n::text), repeat('synthetisch ', 4500) from generate_series(1, 1000) n"
proef_back_up "$map/groot.dump"
pg pg_restore -f - <"$map/groot.dump" >"$map/groot.sql"
audit_erbij 2500 erna 2042-01-01
max_voor=$(sql_proef "select max(id) from audit")
audit_voor=$(audit_tot "$max_voor")
hele_stand >"$map/voor"
echo "$aantal auditregels, dump $(($(wc -c <"$map/groot.dump") / 1048576)) MiB, SQL $(($(wc -c <"$map/groot.sql") / 1048576)) MiB;" \
  "limiet $limiet MiB, afgedwongen: $afdwingen"

onveranderd() { # omschrijving
  hele_stand >"$map/na"
  geval "$1: elke tabel, elke reeks en het schema zijn zoals ervoor" "$(diff "$map/voor" "$map/na" | head -5)" ""
}
mislukt() { # omschrijving, bestand, tekst die de uitvoer moet hebben
  local status=0
  herstel_cli "$2" >"$map/uit" 2>&1 || status=$?
  geval "$1: herstel-cli eindigt met een fout" "$status" 1
  geval "$1: de melding" "$(grep -c -- "$3" "$map/uit")" 1
  onveranderd "$1"
}

grootte=$(wc -c <"$map/groot.sql" | tr -d ' ')
head -c "$((grootte / 2))" "$map/groot.sql" >"$map/kapot.sql"
mislukt "afgebroken halverwege" "$map/kapot.sql" "niet compleet: het slot ontbreekt"
# Alles behalve de laatste regels: elke opdracht is dan al uitgevoerd.
slotregel=$(grep -n '^-- PostgreSQL database dump complete$' "$map/groot.sql" | tail -1 | cut -d: -f1)
head -n "$((slotregel - 1))" "$map/groot.sql" >"$map/kapot.sql"
mislukt "afgebroken vlak vóór het slot" "$map/kapot.sql" "niet compleet: het slot ontbreekt"
# Een opdracht die faalt (geen getal, 22P02), vóór de middelste INSERT van de audit.
midden=$(grep -n '^INSERT INTO public.audit VALUES' "$map/groot.sql" | cut -d: -f1 | awk '{ r[NR] = $1 } END { print r[int((NR + 1) / 2)] }')
awk -v regel="$midden" "NR == regel { print \"INSERT INTO public.audit (id) VALUES ('geen getal');\" } { print }" "$map/groot.sql" >"$map/kapot.sql"
mislukt "een opdracht die halverwege faalt" "$map/kapot.sql" "22P02"

# Het proces wordt gestopt (zoals een pod die verdwijnt) als het bezig is met de audit.
mkfifo "$map/pijp"
herstel_cli "$map/pijp" >"$map/uit" 2>&1 &
proces=$!
head -n "$midden" "$map/groot.sql" >"$map/kapot.sql"
exec 3>"$map/pijp"
cat "$map/kapot.sql" >&3
bezig="select count(*) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()"
halverwege="$bezig and state = 'idle in transaction' and query like 'INSERT INTO public.audit VALUES%'"
for _ in $(seq 300); do
  [ "$(sql_proef "$halverwege")" = 1 ] && break
  sleep 0.1
done
geval "gestopt halverwege: het herstel was bezig met de audit" "$(sql_proef "$halverwege")" 1
# Met systemd-run is het proces een kind van sudo; stop daarom het herstel van deze gemeente, en alleen dat.
pkill -KILL -f "herstel-cli.js $proef_gemeente groot.dump" || true
exec 3>&-
status=0
wait "$proces" || status=$?
geval "gestopt halverwege: geen geslaagd herstel" "$([ "$status" != 0 ] && echo ja)" ja
for _ in $(seq 100); do
  [ "$(sql_proef "$bezig")" = 0 ] && break
  sleep 0.1
done
onveranderd "gestopt halverwege"

for keer in "na de fouten opnieuw" "nog een keer"; do
  begin=$(date +%s)
  status=0
  herstel_cli "$map/groot.sql" >"$map/uit" 2>&1 || status=$?
  duur=$(($(date +%s) - begin))
  piek=$(sed -n 's/^piek //p' "$map/uit")
  piek=$((${piek:-0} / 1024)) # geen regel: het proces is gestopt op de limiet
  echo "$keer: $aantal auditregels, piek $piek MiB van $limiet MiB, $duur seconden, exit $status"
  geval "$keer: het herstel slaagt" "$status $(grep -cx "$proef_gemeente: herstel klaar" "$map/uit")" "0 1"
  [ "$status" = 0 ] || sed 's/^/   /' "$map/uit" | cut -c1-300
  geval "$keer: het piekgebruik past in de limiet" "$([ "$piek" -gt 0 ] && [ "$piek" -lt "$limiet" ] && echo ja)" ja
  geval "$keer: elke auditregel van ervoor staat er, met dezelfde inhoud en volgorde" "$(audit_tot "$max_voor")" "$audit_voor"
done
geval "de auditregels van na de back-up staan er nog" "$(sql_proef "select count(*) from audit where actor like 'erna-%'")" 2500
geval "elk geslaagd herstel heeft een auditregel, een mislukt herstel niet" \
  "$(sql_proef "select count(*) from audit where handeling like 'herstel uit groot.dump, %'")" 2
geval "elk geslaagd herstel legt het betalen stil, een mislukt herstel niet (ADR-0049)" "$(sql_proef "select count(*) from betaalstop")" 2
# De audit, de reeks van de audit, de twee regels hierboven en de betaalstop zijn getoetst; de rest is de back-up.
hele_stand >"$map/na"
geval "elke andere tabel, elke andere reeks en het schema zijn zoals in de back-up" \
  "$(diff <(grep -Ev '^(audit|betaalstop )' "$map/voor") <(grep -Ev '^(audit|betaalstop )' "$map/na") | head -5)" ""
[ "$fouten" = 0 ] || exit 1
echo "Een herstel met $aantal auditregels past in $limiet MiB, en een fout onderweg verandert niets."
