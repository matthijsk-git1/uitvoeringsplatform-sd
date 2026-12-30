#!/bin/bash
# Toetst het platform met veel gegevens en met een storing (AUD-051; ADR-0006 en ADR-0021, aanvulling 2026-12-25). De andere tests
# draaien met weinig gegevens en een gezonde omgeving; een herstel dat vastloopt op een grote audit (AUD-006), een storing die elke
# gemeente raakt (AUD-007) en een lijst die met de jaren trager wordt (AUD-089) blijven daar onopgemerkt. Elke maandag, in de workflow
# `volume`; niet op een pull request.
# Een wegwerp-postgres met twee gemeenten. `groot` krijgt duizenden afgeronde zaken van de Wmo en van Jeugd uit zestien jaar, elk met
# een rij in elke tabel en met auditregels, en daarnaast open werk in één team per domein. `klein` krijgt alleen wat open werk.
# Daarna, met de gebouwde API:
#   1. de lijsten van `groot` komen terug ruim binnen de grens van de BFF, met elke zaak die erop hoort en een auditregel per zaak;
#   2. de vernietigingslijst kiest precies de zaken die voorbij hun bewaartermijn zijn;
#   3. valt de database van `groot` weg, dan blijft de API in dienst en merkt `klein` er niets van; daarna werkt `groot` weer;
#   4. een back-up van `groot` gaat terug binnen het geheugen van de herstelpod, met dezelfde inhoud, en `klein` werkt door.
# De aantallen zijn een eigen keuze en geen gemeten gemeente. De inlogdienst en de objectopslag zijn nagebootst.
# Vereist de gebouwde API (pnpm build), de XSD's van iWmo en iJw, curl, jq en de programma's van postgres (herstel-proef.sh).
#   bash scripts/ci/test-volume.sh [afgeronde zaken per domein, standaard 16000]
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/ci/herstel-proef.sh
. scripts/ci/proefzaken.sh
. scripts/cluster/herstelzaken.sh

afgerond="${1:-16000}"
[[ "$afgerond" =~ ^[0-9]+$ ]] && [ $((afgerond % 16)) = 0 ] || proef_fout "geef een veelvoud van 16, niet: $afgerond"
open=600        # open zaken per domein in één team
consulenten=20  # die het open werk verdelen
PEILDATUM=2026-12-31
[ -f apps/api/dist/main.js ] || proef_fout "geen apps/api/dist/main.js; eerst pnpm build"
# De BFF breekt een verzoek na TIMEOUT_MS af; een lijst die er langer over doet, ziet niemand. Hier geldt de helft, want tussen de
# API en deze postgres zit geen netwerk.
grens=$(sed -n 's/^export const TIMEOUT_MS = \([0-9_]*\);$/\1/p' apps/bff/src/api-proxy/api-proxy.controller.ts | tr -d _)
[[ "$grens" =~ ^[0-9]+$ ]] || proef_fout "geen TIMEOUT_MS in apps/bff/src/api-proxy/api-proxy.controller.ts"
grens=$((grens / 2))

unset DB_HOST PG_COMMANDO
proef_wegwerp_postgres
map=$(mktemp -d "${TMPDIR:-/tmp}/volume.XXXXXX")
processen=()
opruimen() {
  for pid in "${processen[@]}"; do kill "$pid" 2>/dev/null || true; done
  proef_wegwerp_stop
  proef_limiet_weg
  rm -rf "$map"
}
trap opruimen EXIT

fouten=0
geval() { # omschrijving, uitkomst, verwacht
  if [ "$2" = "$3" ]; then echo "ok: $1"; else echo "FOUT: $1: ${2:-niets}, verwacht ${3:-niets}"; fouten=$((fouten + 1)); fi
}
stap() { echo "== $1 ($((SECONDS / 60)) min $((SECONDS % 60)) s)"; }
in_gemeente() { sql_beheer "gemeente_$1" "$2"; }

stap "Twee gemeenten met gegevens"
for naam in groot klein; do
  proef_maak_gemeente "$naam"
  proef_migreer_tot "$(proef_migraties | tail -1)"
done

export GEMEENTEN=groot,klein

# De bewaartermijnen, zoals de migraties ze in de testgemeenten zetten (R-034 van wmo-aanvraag, R-046 van jeugd).
bewaartermijnen_sql="insert into bewaarcategorie (nummer, omschrijving, bewaartermijn_jaren, grondslag, resultaat, domein) values
  ('8.1.1', 'Wmo-voorziening verstrekt', 15, 'Wmo 2015 art. 5.3.4', 'verstrekt', 'wmo'),
  ('8.1.2', 'Individuele jeugdhulpvoorziening verstrekt', 20, 'Selectielijst gemeenten 2020, 8.1.2', 'verstrekt', 'jeugd');"

# Open werk: meldingen en jeugdaanvragen in één team per domein, verdeeld over de consulenten, met een teamleider.
open_werk_sql() { # aantal
  cat <<SQL
insert into team (id, naam, domein) values ('wmo', 'Team Wmo', 'wmo'), ('jeugd', 'Team Jeugd', 'jeugd');
insert into medewerker (id, weergavenaam) select 'c' || n, 'Consulent ' || n from generate_series(1, $consulenten) n;
insert into medewerker (id, weergavenaam) values ('leider', 'Teamleider');
insert into teamlid (team, medewerker, rol) values ('wmo', 'leider', 'teamleider'), ('jeugd', 'leider', 'jeugdteamleider');
insert into teamlid (team, medewerker, rol) select 'wmo', 'c' || n, 'consulent' from generate_series(1, $consulenten) n;
insert into teamlid (team, medewerker, rol) select 'jeugd', 'c' || n, 'jeugdconsulent' from generate_series(1, $consulenten) n;
insert into herkomst (id, soort) values ('open-h', 'invoer');
insert into persoon (id, achternaam, geboortedatum, gegevens_herkomst)
  select 'open-p' || n, 'Synthetisch', '2019-05-01', 'open-h' from generate_series(1, $1) n;
insert into melding (id, meldingsdatum, toegewezen_aan, status, team, hulpvraag)
  select 'open-m' || n, date '2026-11-01' + n % 60, 'c' || 1 + n % $consulenten, 'in behandeling', 'wmo', 'Synthetische hulpvraag'
  from generate_series(1, $1) n;
insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst)
  select 'open-m' || n, 'open-p' || n, 'cliënt', 'zonder BSN', 'open-h' from generate_series(1, $1) n;
insert into jeugdaanvraag (id, team, weg, ontvangen_op, datum_van_ontvangst, voorziening, hulpvraag, instemming_portaal_op)
  select 'open-j' || n, 'jeugd', 'portaal', timestamptz '2026-11-01T09:00:00Z' + n % 60 * interval '1 day',
    date '2026-11-01' + n % 60, 'jeugdhulp-ambulant', 'Synthetische hulpvraag', timestamptz '2026-11-01T09:00:00Z'
  from generate_series(1, $1) n;
insert into persoon (id, achternaam, geboortedatum, gegevens_herkomst)
  select 'open-o' || n, 'Synthetisch', '1990-01-01', 'open-h' from generate_series(1, $1) n;
insert into jeugdbetrokkenheid (aanvraag, rol, persoon, koppelgrond, koppelherkomst)
  select 'open-j' || n, 'jeugdige', 'open-p' || n, 'bsn', 'open-h' from generate_series(1, $1) n
  union all select 'open-j' || n, 'aanvrager', 'open-o' || n, 'bsn', 'open-h' from generate_series(1, $1) n;
insert into jeugdtoewijzing (aanvraag, nummer, consulent, actor, tijdstip)
  select 'open-j' || n, 1, 'c' || 1 + n % $consulenten, 'leider', '2026-11-02T09:00:00Z' from generate_series(1, $1) n;
SQL
}

# Vermenigvuldigt de ene proefzaak van de Wmo en die van Jeugd, in elke tabel waar ze een rij hebben. Een nieuwe tabel doet dus
# vanzelf mee: test-herstel-zaken.sh eist er een rij in. Zaak n krijgt een eigen merkteken en valt in het jaar 2010 + n % 16. De
# inrichting blijft die van de proefzaak. Zonder de controles op verwijzingen, want de tabellen gaan op volgorde van naam; de
# kopie heeft dezelfde verwijzingen als het origineel, en vernietigen en herstellen zien ze gewoon.
vermenigvuldig_sql() { # merkteken, aantal
  cat <<SQL
set session_replication_role = replica;
do \$\$
declare
  tabel record;
  inrichting text[] := array['aanbieder', 'voorziening', 'voorziening_product', 'jeugdproduct', 'team', 'medewerker', 'beheerdernaam', 'teamlid',
    'ooit_ingelogd', 'afwezigheid', 'verdeelregel', 'verdeelregel_wijk', 'gemeente_instelling', 'ondertekening', 'signaalgrens',
    'controle', 'voorstel', 'voorstel_afhandeling', 'nagebootste_gezagsbron_aanwijzing', 'wijk', 'adreswijk', 'wijktabel', 'wijkteam',
    'gebruiksteller'];
  tekst text;
  eigen text;
  blijft text;
  kolommen text;
  waarden text;
begin
  -- Per rij: het merkteken en het jaar van de proefzaak worden die van zaak n.
  tekst := 'replace(replace(replace(replace(to_jsonb(t)::text, ''$1-'', ''$1'' || n || ''-''), ''"2028-02-29'', ''"'' || 2011 + n % 16 || ''-02-28''),
    ''"2027-'', ''"'' || 2010 + n % 16 || ''-''), ''"2028-'', ''"'' || 2011 + n % 16 || ''-'')';
  for blijft in select id from team where strpos(id, '$1-') = 1 union select id from medewerker where strpos(id, '$1-') = 1
    union select id from aanbieder where strpos(id, '$1-') = 1 union select id from voorziening where strpos(id, '$1-') = 1
    union select id from verdeelregel where strpos(id, '$1-') = 1
  loop
    tekst := format('replace(%s, ''"'' || replace(%L, ''$1-'', ''$1'' || n || ''-'') || ''"'', %L)', tekst, blijft, '"' || blijft || '"');
  end loop;
  for tabel in select c.oid, c.relname from pg_class c where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace
    and c.relname <> all (inrichting) and c.relname !~ '_geschiedenis$' and c.relname <> 'audit' order by c.relname
  loop
    -- Kolommen die per zaak uniek moeten zijn en het merkteken niet dragen.
    select coalesce(string_agg(format('|| jsonb_build_object(%L, %s)', a.attname, case
        when a.attname = 'id' then format('case when strpos(t.id, %1\$L) = 1 then replace(t.id, %1\$L, %2\$L || n || ''-'') else gen_random_uuid()::text end', '$1-', '$1')
        when a.atttypid = 'uuid'::regtype then 'gen_random_uuid()'
        when a.attname = 'zaaknummer' then 'volgend_zaaknummer()'
        else format('((t.%I)::text::bigint * 100000 + n)::text', a.attname) end), ' '), '')
      into eigen from pg_attribute a where a.attrelid = tabel.oid and a.attnum > 0 and not a.attisdropped
        and a.attidentity <> 'a' and a.attname in ('id', 'inzending', 'toewijzingsnummer', 'identificatie', 'zaaknummer');
    -- Een kolom die de database zelf vult (een berekende kolom of een vast volgnummer), weigert een waarde.
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum), string_agg('r.' || quote_ident(a.attname), ', ' order by a.attnum)
      into kolommen, waarden from pg_attribute a where a.attrelid = tabel.oid and a.attnum > 0 and not a.attisdropped
        and a.attgenerated = '' and a.attidentity <> 'a';
    execute format('insert into %1\$I (%5\$s) select %6\$s from %1\$I t cross join generate_series(1, $2) n
      cross join lateral jsonb_populate_record(null::%1\$I, (%2\$s)::jsonb %3\$s) r
      where strpos(t::text, %4\$L) > 0', tabel.relname, tekst, eigen, '$1-', kolommen, waarden);
  end loop;
end \$\$;
-- De afgeronde zaken liggen bij hetzelfde team als het open werk.
update melding set team = 'wmo' where team = '$1-T';
update jeugdaanvraag set team = 'jeugd' where team = '$1-JT';
set session_replication_role = origin;
SQL
}

# Per afgeronde zaak de auditregels in haar eigen jaar: het vaststellen, dat de bewaartermijn laat lopen, en de raadplegingen.
audit_sql() { # merkteken, aantal
  cat <<SQL
insert into audit (tijdstip, gemeente, actor, actortype, handeling, objecttype, object_id, doel)
select make_timestamptz(2010 + n % 16, 2, s.dag + r, 9, n % 60, r % 60, 'UTC'), 'groot', 'c' || 1 + n % $consulenten, 'medewerker',
  s.handeling, s.soort, '$1' || n || '-' || s.deel, s.doel
from generate_series(1, $2) n
  cross join (values ('raadplegen', 'melding', 'M', 'termijnen bewaken', 1, 12), ('raadplegen', 'aanvraag', 'A', 'besluit voorbereiden', 1, 6),
    ('raadplegen', 'verslag', 'V', 'onderzoek', 1, 6), ('raadplegen', 'document', 'D', 'onderzoek', 1, 6),
    ('raadplegen', 'bericht', 'B', 'eigen zaak volgen', 1, 6), ('raadplegen', 'beschikking', 'A', 'besluit toetsen', 1, 6),
    ('vaststellen', 'beschikking', 'A', 'besluit nemen', 14, 1),
    ('raadplegen', 'jeugdaanvraag', 'JA', 'jeugd werk verdelen', 1, 12), ('vaststellen', 'jeugdbesluit', 'JA', 'jeugd besluit nemen', 14, 1))
    s(handeling, soort, deel, doel, dag, keer)
  cross join lateral generate_series(1, s.keer) r
order by 1;
SQL
}

in_gemeente klein "$(open_werk_sql 20)" >/dev/null
in_gemeente groot "$bewaartermijnen_sql$(open_werk_sql "$open")" >/dev/null
begin=$SECONDS
# De proefzaak zelf gaat na het vermenigvuldigen weg: ze heeft geen eigen jaar.
in_gemeente groot "$(inrichting_sql volume)$(wmozaak_sql volume)$(jeugdzaak_sql volume volume-ab)" >/dev/null
in_gemeente groot "$(vermenigvuldig_sql volume "$afgerond")" >/dev/null
in_gemeente groot "$(audit_sql volume "$afgerond")" >/dev/null
# De zaken uit 2025 werden de laatste drie maanden bekend: die leest de terugblik (R-086), en het is meer dan een gewoon kwartaal.
for tabel in beschikking_verzending jeugdbesluit_verzending; do
  in_gemeente groot "update $tabel set verzonden_op = current_date - 45, tijdstip = now()
    where verzonden_op between '2025-01-01' and '2025-12-31'" >/dev/null
done
in_gemeente groot "analyze" >/dev/null
rijen=$(in_gemeente groot "select sum(n_live_tup) from pg_stat_user_tables")
echo "   $afgerond afgeronde zaken per domein, $rijen rijen, $(in_gemeente groot "select pg_size_pretty(pg_database_size(current_database()))"), gemaakt in $((SECONDS - begin)) s"

stap "De API"
wacht_op() { # bestand
  for _ in $(seq 100); do
    [ -s "$1" ] && return 0
    sleep 0.1
  done
  proef_fout "geen antwoord in $1"
}
mkdir "$map/objecten"
node scripts/ci/nep-objectopslag.mjs "$map/objecten" >"$map/objectpoort" &
processen+=("$!")
node scripts/ci/nep-inlogdienst.mjs groot klein >"$map/inlogpoort" &
processen+=("$!")
wacht_op "$map/objectpoort"
wacht_op "$map/inlogpoort"
inlog="http://127.0.0.1:$(cat "$map/inlogpoort")"
poort=$(node -e "const s = require('node:net').createServer().listen(0, '127.0.0.1', () => { console.log(s.address().port); s.close(); })")
api="http://127.0.0.1:$poort"
export NO_PROXY=127.0.0.1 no_proxy=127.0.0.1
PORT="$poort" KEYCLOAK_URL="$inlog" API_AUDIENCE=uitvoeringsplatform-api GEZAGSBRON=nagebootst \
  OBJECTOPSLAG_URL="http://127.0.0.1:$(cat "$map/objectpoort")" OBJECTOPSLAG_APP_GROOT_PASSWORD=ongebruikt \
  OBJECTOPSLAG_APP_KLEIN_PASSWORD=ongebruikt \
  OBJECTOPSLAG_INKOMEN_GROOT_PASSWORD=ongebruikt OBJECTOPSLAG_INKOMEN_KLEIN_PASSWORD=ongebruikt KINDSLEUTEL_GEHEIM="$(proef_willekeurig)$(proef_willekeurig)$(proef_willekeurig)$(proef_willekeurig)" \
  node apps/api/dist/main.js >"$map/api.log" 2>&1 &
processen+=("$!")
for _ in $(seq 100); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' "$api/gereed")" = 200 ] && break
  sleep 0.2
done
[ "$(curl -s -o /dev/null -w '%{http_code}' "$api/gereed")" = 200 ] || { tail -5 "$map/api.log"; proef_fout "de API komt niet op"; }

# Vraagt iets aan de API als deze medewerker. Zet de status in $status, de duur in milliseconden in $duur en het antwoord in $map/antwoord.
vraag() { # gemeente, medewerker, rol, pad
  local uit
  uit=$(curl -s --max-time 60 -o "$map/antwoord" -w '%{http_code} %{time_total}' \
    -H "authorization: Bearer $(curl -s "$inlog/token/$1?sub=$2&rol=$3")" "$api$4") || uit="000 60"
  status=${uit% *}
  duur=$(awk -v s="${uit#* }" 'BEGIN { printf "%d", s * 1000 }')
}
audits() { in_gemeente groot "select count(*) from audit where actor = '$1' and handeling = 'raadplegen' and id > $2"; }

# Een lijst: elke zaak die erop hoort, een auditregel per regel, en binnen de grens. De tweede keer telt, want dan is de
# database warm, zoals op een gewone dag.
lijst() { # omschrijving, medewerker, rol, pad, jq-uitdrukking die telt, verwacht aantal, verwacht aantal auditregels
  vraag groot "$2" "$3" "$4"
  local vanaf
  vanaf=$(in_gemeente groot "select max(id) from audit")
  vraag groot "$2" "$3" "$4"
  geval "$1: $(jq "$5" "$map/antwoord" 2>/dev/null || echo geen) regels" "$status $(jq "$5" "$map/antwoord" 2>/dev/null)" "200 $6"
  geval "$1: een auditregel per regel" "$(audits "$2" "$vanaf")" "$7"
  geval "$1: $duur ms, hoogstens $grens ms" "$([ "$duur" -lt "$grens" ] && echo ja)" ja
}

stap "De lijsten van groot"
per_consulent=$((open / consulenten))
lijst "teamwerkvoorraad van de Wmo" leider teamleider /teamwerkvoorraad '.meldingen | length' "$open" "$open"
# De aantallen per stap raadplegen het team en geen zaak (R-083); de momenten achter elke stap komen uit zeven tabellen.
lijst "waar ligt het werk" leider teamleider /teamwerkvoorraad/stappen '[.teams[].stappen[].aantal] | add' "$open" 0
geval "waar ligt het werk: de zaken die klaar kwamen" "$(jq '.teams[0].terugblik.geheel.aantal' "$map/antwoord")" "$((afgerond / 16))"
lijst "werkvoorraad van een consulent" c1 consulent /werkvoorraad '.meldingen | length' "$per_consulent" "$per_consulent"
lijst "teams van Jeugd" leider jeugdteamleider /jeugd/teams 'map(.aanvragen | length) | add' "$open" "$((open + 1))"
lijst "waar ligt het werk bij Jeugd" leider jeugdteamleider /jeugd/teams/stappen '[.teams[].stappen[].aantal] | add' "$open" 0
geval "waar ligt het werk bij Jeugd: de aanvragen die klaar kwamen" "$(jq '.teams[0].terugblik.geheel.aantal' "$map/antwoord")" "$((afgerond / 16))"
lijst "werkvoorraad van een jeugdconsulent" c1 jeugdconsulent /jeugd/werkvoorraad 'length' "$per_consulent" "$per_consulent"
# Er wacht niets op een besluit en er is geen open taak: deze lijsten zijn leeg, ook met alle afgeronde zaken erbij.
lijst "taken van een consulent" c1 consulent /taken '.taken | length' 0 0
lijst "besluiten van de Wmo" leider besluitvormer /besluiten '.besluiten | length' 0 0
lijst "besluiten van Jeugd" leider jeugdbesluitvormer /jeugd/besluiten 'length' 0 0

stap "De bewaartermijnen van groot"
# Bewaartermijn vijftien jaar (R-034 van wmo-aanvraag): op de peildatum zijn alleen de zaken uit 2010 en 2011 aan de beurt.
voorbij=$((afgerond / 8))
lijst "vernietigingslijst van de Wmo" leider teamleider "/vernietigingslijst?peildatum=$PEILDATUM" '.zaken | length' "$voorbij" "$voorbij"
geval "vernietigingslijst: alleen zaken uit 2010 en 2011" \
  "$(jq -r '[.zaken[].laatsteWijziging[:4]] | unique | join(" ")' "$map/antwoord")" "2010 2011"

stap "De database van groot valt weg"
gereed() { curl -s -o /dev/null --max-time 10 -w '%{http_code}' "$api/gereed"; }
klein_werkt() { # omschrijving
  vraag klein leider teamleider /teamwerkvoorraad
  geval "$1: klein ziet de eigen lijst, en alleen die ($duur ms)" "$status $(jq '.meldingen | length' "$map/antwoord")" "200 20"
  geval "$1: klein wacht er niet op" "$([ "$duur" -lt 2000 ] && echo ja)" ja
}
klein_werkt "zonder storing"
pg psql -X -q -d postgres -c "alter database gemeente_groot with allow_connections false" >/dev/null
sql_beheer postgres "select pg_terminate_backend(pid) from pg_stat_activity where datname = 'gemeente_groot'" >/dev/null
vraag groot leider teamleider /teamwerkvoorraad
geval "groot krijgt een nette fout" "$status" 503
geval "groot krijgt die fout snel ($duur ms)" "$([ "$duur" -lt "$grens" ] && echo ja)" ja
geval "de API blijft in dienst" "$(gereed)" 200
klein_werkt "groot ligt eruit"
pg psql -X -q -d postgres -c "alter database gemeente_groot with allow_connections true" >/dev/null
for _ in $(seq 60); do
  vraag groot c1 consulent /werkvoorraad
  [ "$status" = 200 ] && break
  sleep 1
done
geval "groot werkt weer zonder herstart van de API" "$status" 200

stap "Back-up en herstel van groot"
# Elke tabel met het aantal rijen en een vingerafdruk over de inhoud, behalve de audit, die bij een herstel alleen groeit, en
# de betaalstop, die elk herstel zelf zet (ADR-0049).
stand() {
  in_gemeente groot "select format('select %L || count(*) || '' '' || coalesce(sum(hashtextextended(t::text, 0)), 0) from public.%I t;', tablename || ' ', tablename)
    from pg_tables where schemaname = 'public' and tablename not in ('audit', 'betaalstop') order by tablename" >"$map/stand.sql"
  pg psql -X -q -t -A -v ON_ERROR_STOP=1 -d gemeente_groot -f - <"$map/stand.sql"
}
stand >"$map/voor"
audit_voor=$(in_gemeente groot "select count(*) || ' ' || sum(hashtextextended(a::text, 0)) || ' ' || max(id) from audit a")
proef_gemeente=groot
begin=$SECONDS
proef_back_up "$map/groot.dump"
echo "   back-up van $(($(wc -c <"$map/groot.dump") / 1048576)) MiB in $((SECONDS - begin)) s"
# Elke persoon verandert, zodat een herstel dat niets terugzet opvalt.
in_gemeente groot "update persoon set achternaam = 'Veranderd'" >/dev/null
proef_geheugenlimiet
begin=$SECONDS
(pg pg_restore -f - <"$map/groot.dump" | proef_herstel_onder_limiet groot.dump) >"$map/herstel" 2>&1 &
herstel=$!
traagst=0
keren=0
mis=0
while kill -0 "$herstel" 2>/dev/null; do
  vraag klein leider teamleider /teamwerkvoorraad
  keren=$((keren + 1))
  [ "$status" = 200 ] || mis=$((mis + 1))
  [ "$duur" -le "$traagst" ] || traagst=$duur
  sleep 0.5
done
status=0
wait "$herstel" || status=$?
piek=$(sed -n 's/^piek //p' "$map/herstel")
piek=$((${piek:-0} / 1024))
geval "het herstel slaagt ($((SECONDS - begin)) s)" "$status" 0
[ "$status" = 0 ] || tail -5 "$map/herstel" | cut -c1-300
geval "het herstel past in het geheugen van de herstelpod ($piek van $proef_limiet MiB; afgedwongen: $proef_afdwingen)" "$([ "$piek" -gt 0 ] && [ "$piek" -lt "$proef_limiet" ] && echo ja)" ja
geval "tijdens het herstel krijgt klein altijd antwoord ($keren keer)" "$mis" 0
geval "tijdens het herstel wacht klein er niet op (hoogstens $traagst ms)" "$([ "$traagst" -lt 2000 ] && echo ja)" ja
stand >"$map/na"
geval "elke tabel heeft dezelfde inhoud als voor het herstel" "$(diff "$map/voor" "$map/na" | head -5)" ""
geval "het herstel legt het betalen van groot één keer stil (ADR-0049)" "$(in_gemeente groot "select count(*) from betaalstop")" 1
geval "elke auditregel van ervoor staat er nog" \
  "$(in_gemeente groot "select count(*) || ' ' || sum(hashtextextended(a::text, 0)) || ' ' || max(id) from audit a where id <= ${audit_voor##* }")" "$audit_voor"
lijst "teamwerkvoorraad van de Wmo na het herstel" leider teamleider /teamwerkvoorraad '.meldingen | length' "$open" "$open"

stap "Klaar"
[ "$fouten" = 0 ] || { echo "$fouten fout(en)"; exit 1; }
echo "Met $rijen rijen werken de lijsten, de bewaartermijnen en het herstel, en een storing in de ene gemeente raakt de andere niet."
