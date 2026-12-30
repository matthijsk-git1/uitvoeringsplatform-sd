#!/bin/bash
# Toetst dat vernietigd ook vernietigd blijft als de hele database van een gemeente weg is (AUD-038; R-036; ADR-0041, aanvulling
# 2026-12-24). Met het gebouwde beheercommando dat vernietigt, een back-up, `drop database`, en herstel-cli. De objectopslag is
# nagebootst (scripts/ci/nep-objectopslag.mjs); de echte SeaweedFS en de rechten van de sleutels toetst
# register.integratie.test.ts in de job omgeving.
#   1. een echte run schrijft het register, met alle verklaringen en de objecten die nog weg moeten; een proef schrijft niets;
#   2. een lege database: met het register komt geen vernietigde zaak terug, en de verklaringen staan er weer (GC-215);
#   3. zonder register, met een onvolledig register of met dat van een andere gemeente: weigeren, en niets veranderd (GC-216);
#   4. auditregels van de nieuwe database met een nummer dat ook in de back-up staat: beide blijven;
#   5. een nieuwe database schrijft niet over een register dat meer verklaringen kent;
#   6. is het register niet te schrijven, dan wordt er niets vernietigd;
#   7. drie runs tegelijk: het register mist geen zaak;
#   8. een dossier bijzondere bijstand komt ook niet terug, en zijn betaling evenmin.
# Altijd een eigen wegwerp-postgres. Vereist de gebouwde API (pnpm build) en de programma's van postgres
# (scripts/ci/herstel-proef.sh).
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/ci/herstel-proef.sh
. scripts/cluster/herstelzaken.sh

[ -f apps/api/dist/database/herstel-cli.js ] || proef_fout "geen apps/api/dist/database/herstel-cli.js; eerst pnpm build"
unset DB_HOST PG_COMMANDO
proef_wegwerp_postgres
opslag=$(mktemp -d "${TMPDIR:-/tmp}/herstel-register.XXXXXX")
nep_pid=""
opruimen() {
  if [ -n "$nep_pid" ]; then kill "$nep_pid" 2>/dev/null || true; fi
  proef_wegwerp_stop
  rm -rf "$opslag"
}
trap opruimen EXIT
mkdir "$opslag/data"
node scripts/ci/nep-objectopslag.mjs "$opslag/data" >"$opslag/poort" &
nep_pid=$!
for _ in $(seq 1 50); do [ -s "$opslag/poort" ] || sleep 0.1; done
[ -s "$opslag/poort" ] || proef_fout "de nagebootste objectopslag start niet"
OBJECTOPSLAG_URL="http://127.0.0.1:$(cat "$opslag/poort")"
export OBJECTOPSLAG_URL OBJECTOPSLAG_BEHEER_PASSWORD=ongebruikt OBJECTOPSLAG_REGISTER_PASSWORD=ongebruikt
export VERNIETIGER_VLIETDORP_PASSWORD=ongebruikt NO_PROXY=127.0.0.1 no_proxy=127.0.0.1
register="$opslag/data/register-vlietdorp/vernietigingsregister.json"

fouten=0
geval() { # omschrijving, uitkomst, verwacht
  if [ "$2" = "$3" ]; then echo "ok: $1"; else echo "FOUT: $1: ${2:-niets}, verwacht ${3:-niets}"; fouten=$((fouten + 1)); fi
}
herstel() { # wat er verwacht wordt (gelukt of geweigerd), extra argumenten
  local verwacht="$1" uitkomst=gelukt
  uitvoer=$(proef_herstel "$bestand" --toegang-uit-back-up "${@:2}") || uitkomst=geweigerd
  geval "het herstel is $verwacht${2:+ met ${*:2}}" "$uitkomst" "$verwacht"
  if [ "$uitkomst" != "$verwacht" ]; then echo "$uitvoer"; fi
}
gemeld() { sed -n "s/^$proef_gemeente: $1//p" <<<"$uitvoer"; }
vernietig() { # argumenten; geeft de uitvoer, met de status als laatste regel
  local status=0
  node apps/api/dist/vernietiger/main.js vlietdorp "$@" 2>&1 || status=$?
  echo "status $status"
}
nieuwe_database() {
  sql_beheer postgres "drop database gemeente_vlietdorp with (force)"
  sql_beheer postgres "create database gemeente_vlietdorp"
  proef_migreer_tot "$laatste"
}
zaken() { sql_proef "select string_agg(id, ' ' order by id) from melding"; }
verklaringen() { sql_proef "select string_agg(row_to_json(v)::text, E'\n' order by zaak) from vernietigingsverklaring v"; }
veld() { node -e 'const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); console.log(eval(process.argv[2]))' "$register" "$1"; }

laatste=$(proef_migraties | tail -1)
# Een echte naam van een testgemeente, in een eigen, verse postgres.
proef_maak_gemeente vlietdorp
proef_migreer_tot "$laatste"

# Een afgeronde zaak met een document, een persoon zonder BSN en de audit die de laatste wijziging bepaalt.
zaak() { # nummer, dag van het besluit
  sql_proef "insert into herkomst (id, soort) values ('$1-H', 'invoer');
    insert into persoon (id, achternaam, gegevens_herkomst) values ('$1-P', 'Proefpersoon', '$1-H');
    insert into melding (id, meldingsdatum, toegewezen_aan, status, team) values ('$1', '$2', 'proef', 'afgerond', 'standaard');
    insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst)
      values ('$1', '$1-P', 'cliënt', 'zonder BSN', '$1-H');
    insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
      values ('$1-A', '$1', 'begeleiding', '$2', 'portaal', '$2T09:15:00Z');
    insert into conceptbeschikking (aanvraag, volgnummer, opgeslagen_door, opgeslagen_op)
      values ('$1-A', 1, 'proef', '$2T10:00:00Z');
    insert into aanbieding (aanvraag, volgnummer, aangeboden_door, aangeboden_op) values ('$1-A', 1, 'proef', '$2T10:00:00Z');
    insert into beschikking (aanvraag, volgnummer, inhoud, sjabloonversie, toets, dagtekening, bekendgemaakt_op, vastgesteld_door)
      values ('$1-A', 1, jsonb_build_object('synthetisch', true), 'proef', 'nooit', '$2', '$2T10:00:00Z', 'proef');
    insert into document (id, melding, soort, herkomst, onderwerp, mediatype, grootte, sha256, objectsleutel, objectversie,
        toegevoegd_door, toegevoegd_op)
      values ('$1-D', '$1', 'overig', 'consulent', 'proef', 'application/pdf', 10, repeat('a', 64), '$1-sleutel', 'v1', 'proef',
        '$2T09:30:00Z');
    insert into audit (tijdstip, gemeente, actor, actortype, handeling, objecttype, object_id, doel) values
      ('$2T10:00:00Z', 'vlietdorp', 'proef', 'medewerker', 'vaststellen', 'beschikking', '$1-A', 'besluit nemen')"
}
akkoord() { # nummer, laatste wijziging
  sql_proef "insert into vernietigingsoordeel (zaak, oordeel, door, tijdstip, laatste_wijziging)
    values ('$1', 'akkoord', 'proef', now(), '$2')"
}
if [ "$(sql_proef "select count(*) from team where id = 'standaard'")" = 0 ]; then
  sql_proef "insert into team (id, naam) values ('standaard', 'Proefteam')"
fi
sql_proef "insert into medewerker (gebruikersnaam, naam) values ('proef', 'Proef') on conflict do nothing" 2>/dev/null || true
sql_proef "insert into teamlid (team, medewerker, rol) values ('standaard', 'proef', 'teamleider')" 2>/dev/null || true
sql_proef "insert into voorziening (id, naam) values ('begeleiding', 'Begeleiding') on conflict do nothing"

# M-1 van GC-215, V-1 en V-2 die het commando zelf vernietigt, en B-1 die blijft.
zaak M-1 2027-02-15
zaak V-1 2011-02-15
zaak V-2 2011-02-15
zaak B-1 2026-02-15
bestand="$opslag/oud.dump"
proef_back_up "$bestand"

echo "== 1. Vernietigen schrijft het register"
# M-1 wordt vernietigd op 2042-02-18; het commando toetst op de echte klok, dus dat doet de beheerrol, zoals in geval 7 van
# test-herstel-schema.sh.
sql_proef "insert into vernietigingsverklaring (zaak, categorie, omschrijving, bewaartermijn_jaren, grondslag, laatste_wijziging,
    vroegste_dag, aanleiding, akkoord_door, akkoord_op, vernietigd_op, systeem, versie, wijze, aantal_documenten)
  values ('M-1', '8.1.1', 'Wmo-voorziening verstrekt', 15, 'Wmo 2015, art. 5.3.4', '2027-02-15', '2042-02-15',
    'termijn verstreken', 'proef', '2042-02-17T09:00:00+01:00', '2042-02-18T10:00:00.123456+01:00', 'proef', '$laatste',
    'verwijderd', 1);
  insert into te_vernietigen_object (zaak, objectsleutel) values ('M-1', 'M-1-sleutel');
  delete from document where melding = 'M-1'; delete from beschikking where aanvraag = 'M-1-A';
  delete from aanbieding where aanvraag = 'M-1-A'; delete from conceptbeschikking where aanvraag = 'M-1-A';
  delete from aanvraag where melding = 'M-1'; delete from betrokkenheid where melding = 'M-1';
  delete from melding where id = 'M-1'; delete from persoon where id = 'M-1-P'; delete from herkomst where id = 'M-1-H'"
akkoord V-1 2011-02-15
uitkomst=$(vernietig)
geval "een proef schrijft geen register" "$(grep -c '^status 0$' <<<"$uitkomst") $([ -e "$register" ] && echo wel || echo geen)" "1 geen"
uitkomst=$(vernietig --voer-uit --zaak=V-1)
geval "de run vernietigt V-1 en meldt het register" \
  "$(grep -cE '^(vlietdorp: vernietigd V-1|vlietdorp: register: bijgewerkt, 2 verklaringen, 1 object wacht nog|status 0)$' <<<"$uitkomst")" 3
[ -e "$register" ] || { echo "$uitkomst"; proef_fout "geen register; de rest heeft geen zin"; }
geval "het register is volledig en kent elke verklaring en elk wachtend object" \
  "$(veld '[r.gemeente, r.volledig, r.verklaringen.map((v) => v.zaak), r.objecten.map((o) => o.objectsleutel)].join(" ")')" \
  "vlietdorp true M-1,V-1 M-1-sleutel"
geval "geen naam, BSN of oordeel in het register" "$(grep -ciE 'proefpersoon|[^0-9][0-9]{9}[^0-9]|oordeel' "$register" || true)" 0
verklaringen_voor=$(verklaringen)
cp "$register" "$opslag/goed.json"

echo "== 2. De database is weg; herstel met het register"
nieuwe_database
herstel gelukt
geval "GC-215: M-1 is niet terug, de verklaring van 2042-02-18 staat er weer, met een auditregel 'opnieuw vernietigen na herstel'" \
  "$(sql_proef "select (select count(*) from melding where id = 'M-1')
    || ' ' || (select count(*) from vernietigingsverklaring where zaak = 'M-1'
      and (vernietigd_op at time zone 'Europe/Amsterdam')::date = '2042-02-18')
    || ' ' || (select count(*) from audit where object_id = 'M-1' and handeling = 'opnieuw vernietigen na herstel'
      and actortype = 'beheer')")" "0 1 1"
geval "ook V-1 blijft weg, met haar persoon; de andere zaken staan er" \
  "$(zaken) $(sql_proef "select string_agg(id, ' ' order by id) from persoon")" "B-1 V-2 B-1-P V-2-P"
geval "de verklaringen zijn gelijk aan die van vóór het verlies, tot op de microseconde" "$(verklaringen)" "$verklaringen_voor"
geval "het object dat nog weg moest, staat weer op de lijst" \
  "$(sql_proef "select string_agg(zaak || ' ' || objectsleutel, ',') from te_vernietigen_object")" "M-1 M-1-sleutel"
geval "het herstel meldt het" "$(gemeld 'vernietigingsregister ') $(gemeld 'verklaringen bewaard ') $(gemeld 'opnieuw vernietigd ')" \
  "volledig 2 2"
geval "de auditregel van het herstel noemt het register" "$(sql_proef "select count(*) from audit where objecttype = 'database'
  and handeling = 'herstel uit oud.dump, stand $laatste, met het vernietigingsregister'")" 1

echo "== 3. Zonder volledig register weigert het herstel"
weigert() { # omschrijving, deel van de melding
  local audit_voor
  audit_voor=$(sql_proef "select count(*) from audit")
  herstel geweigerd
  geval "$1: het herstel zegt waarom" "$(grep -c "het vernietigingsregister $2.*--zonder-volledig-register" <<<"$uitvoer")" 1
  geval "$1: er is niets veranderd" "$(zaken) $(sql_proef "select count(*) from audit")" " $audit_voor"
}
nieuwe_database
node -e 'const fs = require("fs"); const r = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  const zet = (naam, over) => fs.writeFileSync(process.argv[2] + "/" + naam + ".json", JSON.stringify({ ...r, ...over }));
  zet("begonnen", { volledig: false, verklaringen: r.verklaringen.filter((v) => v.zaak === "M-1") });
  zet("anders", { gemeente: "heuvelstad" });' "$opslag/goed.json" "$opslag"
cp "$opslag/begonnen.json" "$register"
weigert "een run die niet is afgerond" "is onvolledig: een run is begonnen en niet afgerond"
cp "$opslag/anders.json" "$register"
weigert "het register van een andere gemeente" "is van een andere gemeente"
head -c 200 "$opslag/goed.json" >"$register"
weigert "een afgebroken register" "is niet te lezen (RegisterOngeldig)"
kill "$nep_pid" && wait "$nep_pid" 2>/dev/null || true
nep_pid=""
weigert "de objectopslag is niet bereikbaar" "is niet te lezen"
node scripts/ci/nep-objectopslag.mjs "$opslag/data" >"$opslag/poort2" &
nep_pid=$!
for _ in $(seq 1 50); do [ -s "$opslag/poort2" ] || sleep 0.1; done
OBJECTOPSLAG_URL="http://127.0.0.1:$(cat "$opslag/poort2")"
cp "$opslag/begonnen.json" "$register"
herstel gelukt --zonder-volledig-register
geval "met een bevestiging geldt wat het onvolledige register wel weet: M-1 blijft weg, V-1 komt terug" "$(zaken)" "B-1 V-1 V-2"
rm "$register"
nieuwe_database
herstel geweigerd
geweigerd=$(grep -c 'het vernietigingsregister ontbreekt.*--zonder-volledig-register' <<<"$uitvoer")
zaken_geweigerd=$(zaken)
herstel gelukt --zonder-volledig-register
geval "GC-216: zonder register geweigerd met 'het vernietigingsregister ontbreekt' en zonder 'M-1'; bevestigd: 'zonder volledig vernietigingsregister' in de audit" \
  "$geweigerd ${zaken_geweigerd:-leeg} $(sql_proef "select count(*) from audit where objecttype = 'database'
    and handeling = 'herstel uit oud.dump, stand $laatste, zonder volledig vernietigingsregister'")" "1 leeg 1"
geval "het herstel meldt dat het register niet volledig was" "$(gemeld 'vernietigingsregister ')" "niet volledig"

echo "== 4. Auditregels van de nieuwe database met een nummer uit de back-up"
cp "$opslag/goed.json" "$register"
max_back_up=$(sql_proef "select max(id) from audit where handeling = 'vaststellen'")
nieuwe_database
al=$(sql_proef "select coalesce(max(id), 0) from audit")
[ "$al" -lt "$max_back_up" ] || proef_fout "de nieuwe database heeft al meer auditregels dan de back-up; de proef toetst niets"
sql_proef "insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
  select 'vlietdorp', 'proef-nieuw', 'medewerker', 'raadplegen', 'melding', 'N-' || n, 'na het verlies' from generate_series($al + 1, $max_back_up + 2) n"
dubbel=$((max_back_up - al))
herstel gelukt
geval "elke regel van de nieuwe database staat er nog" \
  "$(sql_proef "select count(*) || ' ' || count(distinct object_id) from audit where actor = 'proef-nieuw'")" \
  "$((dubbel + 2)) $((dubbel + 2))"
geval "de regels uit de back-up staan er ook, met hun eigen nummer" \
  "$(sql_proef "select count(*) || ' ' || max(id) from audit where handeling = 'vaststellen'")" "4 $max_back_up"
geval "het herstel meldt de regels met een nieuw nummer, en geen afwijkende" \
  "$([ "$(gemeld 'hernummerd ')" -ge "$dubbel" ] && echo ja) $(gemeld 'afwijkend ')" "ja 0"
geval "de teller telt verder" "$(sql_proef "select nextval('audit_id_seq') > (select max(id) from audit)")" t
herstel gelukt
geval "een tweede herstel kent de back-up en hernummert niets" "$(gemeld 'hernummerd ') $(gemeld 'vernietigingsregister ')" "0 niet nodig"

echo "== 5. Een nieuwe database schrijft niet over een register dat meer weet"
nieuwe_database
uitkomst=$(vernietig --voer-uit)
geval "het commando weigert en noemt het aantal verklaringen dat de database mist" \
  "$(grep -c 'er is niets vernietigd: het vernietigingsregister kent 2 verklaringen die de database niet kent' <<<"$uitkomst") \
$(tail -1 <<<"$uitkomst")" "1 status 1"
geval "het register is niet veranderd" "$(cmp "$opslag/goed.json" "$register" && echo gelijk)" gelijk

echo "== 6. Het register is niet te schrijven"
herstel gelukt
akkoord V-2 2011-02-15
goede_url="$OBJECTOPSLAG_URL"
OBJECTOPSLAG_URL="http://127.0.0.1:9"
uitkomst=$(vernietig --voer-uit)
OBJECTOPSLAG_URL="$goede_url"
geval "er wordt niets vernietigd en het commando eindigt met een fout" \
  "$(grep -c 'het vernietigingsregister is niet te schrijven; er is niets vernietigd' <<<"$uitkomst") \
$(tail -1 <<<"$uitkomst") $(zaken)" "1 status 1 B-1 V-2"
# Alleen V-2: M-1 heeft een verklaring van 2042, en een object verdwijnt niet vóór de vernietiging (migratie 0038).
uitkomst=$(vernietig --voer-uit --zaak=V-2)
geval "met de objectopslag terug gaat V-2 weg en staat ze in het register" \
  "$(tail -1 <<<"$uitkomst") $(zaken) $(veld 'r.volledig + " " + r.verklaringen.map((v) => v.zaak)')" "status 0 B-1 true M-1,V-1,V-2"

echo "== 7. Drie runs tegelijk"
for n in 3 4 5; do
  zaak "V-$n" 2011-02-15
  akkoord "V-$n" 2011-02-15
done
runs=()
for n in 3 4 5; do
  vernietig --voer-uit "--zaak=V-$n" >"$opslag/run-$n" &
  runs+=($!)
done
wait "${runs[@]}"
geval "elke run lukt, en het register mist geen zaak" \
  "$(tail -qn 1 "$opslag"/run-* | sort | uniq -c | tr -s ' ') $(veld 'r.volledig + " " + r.verklaringen.map((v) => v.zaak)')" \
  " 3 status 0 true M-1,V-1,V-2,V-3,V-4,V-5"

echo "== 8. Een dossier bijzondere bijstand (R-073 van inkomen; ADR-0041, aanvulling 2026-12-27)"
# Het echte commando vernietigt I-1, met zijn betaling. Daarna is de database weg; de back-up van ervoor kent het dossier nog.
# Een nieuwe database, want na een herstel staat het betalen stil (ADR-0049), en een nieuw register dat bij die database hoort.
rm "$register"
nieuwe_database
sql_proef "$(bewaartermijn_inkomen_sql)" >/dev/null
sql_proef "$(oud_inkomensdossier_sql I-1)" >/dev/null
van_i() { sql_proef "$(rijen_per_tabel_sql I-1)" | grep -v ' 0 ' | cut -d' ' -f1 | tr '\n' ' '; }
geval "vooraf heeft het dossier een betaling en een persoon" "$(van_i | grep -oE '(^| )(betaalopdracht|persoon) ' | wc -l | tr -d ' ')" 2
bestand="$opslag/inkomen.dump"
proef_back_up "$bestand"
uitkomst=$(vernietig --voer-uit --zaak=I-1-IA)
geval "het commando vernietigt het dossier" "$(grep -cE '^(vlietdorp: vernietigd I-1-IA|status 0)$' <<<"$uitkomst")" 2
geval "het register kent het dossier, met het domein" \
  "$(veld 'r.volledig + " " + r.verklaringen.filter((v) => v.domein === "inkomen").map((v) => v.zaak)')" "true I-1-IA"
over=$(van_i)
verklaringen_voor=$(verklaringen)
nieuwe_database
herstel gelukt
geval "na het herstel in een lege database is er niets van het dossier terug, ook geen betaling en geen persoon" "$(van_i)" "$over"
geval "de verklaring is gelijk aan die van vóór het verlies" "$(verklaringen)" "$verklaringen_voor"
geval "de audit noemt het opnieuw vernietigen, met het doel van Inkomen" \
  "$(sql_proef "select string_agg(objecttype || ' ' || doel, ',') from audit where object_id = 'I-1-IA' and handeling = 'opnieuw vernietigen na herstel'")" \
  "inkomensaanvraag bewaartermijn inkomen bewaken"

[ "$fouten" = 0 ] || { echo "$fouten fout(en)"; exit 1; }
echo "Vernietigd blijft vernietigd, ook als de hele database weg is."
