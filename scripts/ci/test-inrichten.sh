#!/bin/bash
# Richt een derde, verzonnen gemeente in uit haar bestand (AUD-050; R-050; ADR-0051, aanvulling 2026-12-25) en toetst dat er niets ontbreekt. Met
# het gebouwde commando, het voorbeeld `infra/inrichting/polderveen.json` en de echte migraties:
#   1. na de migraties heeft een nieuwe gemeente nog geen inrichting: geen migratie vult haar;
#   2. een bestand met fouten: alle fouten in beeld, uitgang 2, en niets veranderd;
#   3. een proef: niets veranderd, ook geen auditregel;
#   4. met --voer-uit: elke tabel met een geschiedenis (ADR-0051) heeft een rij en elke kolom een waarde. Zo laat een migratie met een nieuwe
#      tabel of kolom deze controle falen, tot ook het bestand haar kent. Elke wijziging staat in de geschiedenis en in de audit;
#   5. nog een keer: niets te doen;
#   6. een gewijzigd bestand: wijzigt en voegt toe, en wat er niet meer in staat blijft staan;
#   7. wat de gemeente zelf beheert (de ondertekening, het aanbod, de verdeelregel, het team van een wijk, de signaalgrenzen, de naam van een team en het team voor nieuwe zaken), blijft staan en komt in het
#      verslag; alleen met een eigen vlag wijzigt het toch (R-074 tot en met R-077 en R-082, ADR-0052);
#   8. iets wat nooit verandert, of een fout van de database halverwege: uitgang 1, en niets veranderd;
#   9. een schema dat achterloopt, een onbekende gemeente en een bestand dat er niet is: uitgang 1 of 2, en niets veranderd;
#  10. de landelijke bedragen van Inkomen met het commando `normen` (ADR-0048): een proef, uitvoeren, nog een keer, en een correctie;
#  11. het commando `narekenen` (ADR-0048) met de rol van Inkomen: het leest en schrijft wat het nodig heeft; een argument weigert het;
#  12. het commando `wijken` met `infra/wijken/` (R-081): een proef, uitvoeren, nog een keer, een nieuwe tabel, een oudere, en een fout bestand.
# Altijd een eigen wegwerp-postgres. Vereist de gebouwde API (pnpm build) en de programma's van postgres
# (scripts/ci/herstel-proef.sh).
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/ci/herstel-proef.sh

[ -f apps/api/dist/beheer/inrichten-cli.js ] || proef_fout "geen apps/api/dist/beheer/inrichten-cli.js; eerst pnpm build"
unset DB_HOST PG_COMMANDO INIT_CWD
proef_wegwerp_postgres
map=$(mktemp -d "${TMPDIR:-/tmp}/inrichten.XXXXXX")
opruimen() {
  proef_wegwerp_stop
  rm -rf "$map"
}
trap opruimen EXIT
voorbeeld=infra/inrichting/polderveen.json
landelijk=infra/normen/inkomen.json

fouten=0
geval() { # omschrijving, uitkomst, verwacht
  if [ "$2" = "$3" ]; then echo "ok: $1"; else echo "FOUT: $1: ${2:-niets}, verwacht ${3:-niets}"; fouten=$((fouten + 1)); fi
}
bevat() { # omschrijving, tekst die in de uitvoer hoort
  if grep -qF -- "$2" <<<"$uitvoer"; then echo "ok: $1"; else
    echo "FOUT: $1: '$2' staat niet in de uitvoer:"
    echo "$uitvoer"
    fouten=$((fouten + 1))
  fi
}
richt_in() { # verwachte uitgang, argumenten; zet $uitvoer
  local verwacht="$1" uitgang=0
  shift
  uitvoer=$(node apps/api/dist/beheer/inrichten-cli.js "$@" 2>&1) || uitgang=$?
  geval "inrichten ${*#"$map/"}: uitgang" "$uitgang" "$verwacht"
  if [ "$uitgang" != "$verwacht" ]; then echo "$uitvoer"; fi
}
normen() { # verwachte uitgang, argumenten; zet $uitvoer
  local verwacht="$1" uitgang=0
  shift
  uitvoer=$(node apps/api/dist/inkomen/normen-cli.js "$@" 2>&1) || uitgang=$?
  geval "normen ${*#"$map/"}: uitgang" "$uitgang" "$verwacht"
  if [ "$uitgang" != "$verwacht" ]; then echo "$uitvoer"; fi
}
# Het voorbeeld met één wijziging: een regel javascript op `b`. Geeft het pad.
bestand_met() { # naam, javascript
  node -e "const b = JSON.parse(require('node:fs').readFileSync('$voorbeeld', 'utf8')); $2; process.stdout.write(JSON.stringify(b))" >"$map/$1.json"
  echo "$map/$1.json"
}

# De tabellen met een geschiedenis van de inrichting, uit de database zelf, en de tabel met teams (ADR-0035).
tabellen() {
  sql_proef "select tgrelid::regclass from pg_trigger where tgname = 'inrichting_vastleggen' order by 1"
  echo team
}
# Alles wat het commando kan raken, met de geschiedenis en de audit, als één getal.
alles() {
  {
    for tabel in $(tabellen) inrichting_geschiedenis team_geschiedenis; do
      sql_proef "select '$tabel', to_jsonb(t) from $tabel t order by 2"
    done
    sql_proef "select 'audit', to_jsonb(a) from audit a order by 2"
  } | sha256sum
}

proef_maak_gemeente polderveen
laatste=$(proef_migraties | tail -1)
een_na_laatste=$(proef_migraties | tail -2 | head -1)
proef_migreer_tot "$een_na_laatste"
richt_in 1 polderveen "$voorbeeld" --voer-uit
bevat "een schema dat achterloopt" "draai eerst de migraties"
normen 1 "$landelijk" --voer-uit
bevat "normen op een schema dat achterloopt" "draai eerst de migraties"
proef_migreer_tot "$laatste"

leeg=""
for tabel in $(tabellen); do
  # Het standaardteam komt uit migratie 0004; dat bestaat in elke gemeente.
  if [ "$(sql_proef "select count(*) from $tabel")" != "$([ "$tabel" = team ] && echo 1 || echo 0)" ]; then leeg="$leeg $tabel"; fi
done
geval "na de migraties is er nog geen inrichting" "$leeg" ""
eerst=$(alles)

echo "Een bestand met fouten:"
richt_in 2 polderveen "$(bestand_met fout "b.instelling.gemeentecode = '99'; b.voorzieningen[0].product.code = 'TE-LANG'; delete b.instelling.toets")" --voer-uit
for veld in instelling.gemeentecode instelling.toets voorzieningen.0.product.code; do bevat "meldt $veld" "$veld: "; done
richt_in 2 polderveen "$(bestand_met verwijzing "b.aanbieders[0].id = 'iemand-anders'")" --voer-uit
bevat "meldt een aanbieder die ontbreekt" "aanbieder aanbieder-polderveen staat niet bij aanbieders"
richt_in 2 polderveen "$(bestand_met andere "b.gemeente = 'vlietdorp'")" --voer-uit
bevat "meldt het bestand van een andere gemeente" "het bestand is van vlietdorp"
richt_in 2 vlietdorp "$voorbeeld" --voer-uit
bevat "een gemeente die hier niet draait" "onbekende gemeente"
richt_in 2 polderveen "$map/bestaat-niet.json" --voer-uit
richt_in 2 polderveen "$voorbeeld" --voeruit
geval "na zes geweigerde opdrachten is niets veranderd" "$(alles)" "$eerst"

echo "Een proef:"
richt_in 0 polderveen "$voorbeeld"
bevat "de proef zegt dat er niets verandert" "proef: er verandert niets"
bevat "de proef noemt de wijzigingen" 'zou toevoegen bewaarcategorie 8.1.1: '
geval "na de proef is niets veranderd" "$(alles)" "$eerst"

echo "Uitvoeren:"
regels_eerst=$(sql_proef "select count(*) from audit")
richt_in 0 polderveen "$voorbeeld" --voer-uit
bevat "alles is toegevoegd; het standaardteam bestond al" "klaar: toegevoegd 28, gewijzigd 1, ongewijzigd 0, niet in het bestand 0"
ontbreekt=""
for tabel in $(tabellen); do
  for kolom in $(sql_proef "select attname from pg_attribute where attrelid = '$tabel'::regclass and attnum > 0 and not attisdropped"); do
    # Een product en een eerste verdeelregel uit het bestand gelden vanaf het begin: ze hebben geen ingangsdag (R-075 en R-076).
    case "$tabel.$kolom" in voorziening_product.geldt_van | jeugdproduct.geldt_van | verdeelregel.geldt_van) continue ;; esac
    # Eén consulent per wijk: die verdeelregel is er niet meer (R-082). Oude rijen blijven staan, nieuwe komen er niet.
    case "$tabel" in verdeelregel_wijk) continue ;; esac
    # Een voorstel hoort bij een beheerder en een goedkeurder (R-079 en R-080); het bestand heeft er geen nodig.
    case "$tabel.$kolom" in controle.voorstel | parameter.voorstel) continue ;; esac
    if [ "$(sql_proef "select count(\"$kolom\") > 0 from $tabel")" != t ]; then ontbreekt="$ontbreekt $tabel.$kolom"; fi
  done
done
geval "elke tabel en elke kolom van de inrichting is gevuld" "$ontbreekt" ""
geval "elke wijziging geeft één auditregel, op naam van de beheerrol" \
  "$(sql_proef "select count(*) || ' ' || string_agg(distinct actortype || ' ' || doel, ', ' order by actortype || ' ' || doel) from audit where id > $regels_eerst")" \
  "29 beheer inrichting beheren, beheer toegang inrichten"
geval "elke wijziging staat in de geschiedenis" \
  "$(sql_proef "select (select count(*) from inrichting_geschiedenis where soort <> 'beginstand') || ' ' || (select count(*) from team_geschiedenis where soort <> 'beginstand')")" "26 3"

daarna=$(alles)
richt_in 0 polderveen "$voorbeeld" --voer-uit
bevat "nog een keer: niets te doen" "klaar: toegevoegd 0, gewijzigd 0, ongewijzigd 29, niet in het bestand 0"
geval "nog een keer: niets veranderd" "$(alles)" "$daarna"

echo "Een gewijzigd bestand:"
richt_in 0 polderveen "$(bestand_met later "b.instelling.gemeentecode = '9997'; b.instelling.toets = 'nooit'; b.voorzieningen.pop(); b.verdeelregels = [{ team: 'standaard', soort: 'geen' }]; b.wijkteams = [{ wijkcode: '999701', team: 'standaard' }];
  b.aanbieders.push({ id: 'aanbieder-twee', naam: 'Aanbieder Twee (synthetisch)', agbCode: '00000004' })")" --voer-uit
bevat "wijzigt de gemeentecode" 'gewijzigd gemeente_instelling gemeente_instelling: gemeentecode van "9998" naar "9997"'
bevat "een controle zet het bestand niet uit (R-078)" 'beheert de gemeente zelf en blijft staan: controle toets: aan ja, in het bestand nee'
bevat "hoe een team verdeelt, kiest de gemeente" 'blijft staan: verdeelregel team standaard: soort "caseload", in het bestand "geen"'
bevat "een voorziening die er niet meer in staat, blijft" "staat niet in het bestand en blijft staan: voorziening begeleiding"
geval "de voorziening staat er nog, met haar product" \
  "$(sql_proef "select count(*) from voorziening v join voorziening_product p on p.voorziening = v.id where v.id = 'begeleiding'")" 1
geval "de verdeelregel bleef zoals hij was" "$(sql_proef "select count(*) from verdeelregel where team = 'standaard'")" 1
bevat "een wijk erbij krijgt haar team (R-082)" 'toegevoegd wijkteam 999701: '
bevat "een wijk die er niet meer in staat, houdt haar team" "staat niet in het bestand en blijft staan: wijkteam 999801"

echo "Wat de gemeente zelf beheert:"
sql_proef "insert into ondertekening (domein, functie, mandaatbesluit) values ('wmo', 'afdelingsmanager Zorg', 'Mandaatbesluit van de gemeente')"
sql_proef "insert into signaalgrens (termijn, dagen) values ('wmo-beslissen', 8)"
sql_proef "insert into parameter (naam, niveau, eenheid, waarde, geldt_van, geldt_tot_en_met, bron)
  values ('draagkrachtpercentage', 'gemeente', 'honderdste procent', 3000, '2027-03-01', '2027-12-31', 'Nieuw beleid van de gemeente (synthetisch)')"
sql_proef "insert into voorziening_product (voorziening, aanbieder, categorie, code, geldt_van)
  select voorziening, aanbieder, categorie, 'PH02', (now() at time zone 'Europe/Amsterdam')::date from voorziening_product
  where voorziening = 'hulp-bij-het-huishouden'"
sql_proef "update aanbieder set naam = 'Zorg Polderveen' where id = 'aanbieder-polderveen'"
sql_proef "insert into team (id, naam, domein) values ('wijkteam', 'Wijkteam', 'wmo')"
sql_proef "update team set naam = 'Team Zorg' where id = 'standaard'"
sql_proef "update gemeente_instelling set wmo_team = 'wijkteam'"
sql_proef "insert into wijkteam (wijkcode, team) values ('999701', 'wijkteam')"
aanbod() { sql_proef "select (select code || ' ' || (geldt_van is null)::text from voorziening_product where voorziening = 'hulp-bij-het-huishouden' order by id desc limit 1)
  || ' ' || (select count(*) from voorziening_product where voorziening = 'hulp-bij-het-huishouden')
  || ' ' || (select naam from aanbieder where id = 'aanbieder-polderveen') || ', ' || (select naam from team where id = 'standaard')
  || ', ' || (select wmo_team from gemeente_instelling)"; }
ondertekent() { sql_proef "select functie || ' ' || count(*) over () from ondertekening where domein = 'wmo' order by geldt_van desc, id desc limit 1"; }
daarna=$(alles)
richt_in 0 polderveen "$map/later.json" --voer-uit
bevat "het verslag noemt het verschil" 'beheert de gemeente zelf en blijft staan: ondertekening wmo: functie "afdelingsmanager Zorg", in het bestand "'
bevat "het verslag noemt het product" 'blijft staan: voorziening_product hulp-bij-het-huishouden: code "PH02", in het bestand "PH01", laatste_dag leeg, in het bestand "2030-12-31"'
bevat "het verslag noemt de aanbieder" 'blijft staan: aanbieder aanbieder-polderveen: naam "Zorg Polderveen", in het bestand "'
bevat "het verslag noemt het team" 'blijft staan: team standaard: naam "Team Zorg", in het bestand "Team Wmo Polderveen"'
bevat "het verslag noemt het team voor nieuwe zaken" 'blijft staan: gemeente_instelling gemeente_instelling: wmo_team "wijkteam", in het bestand "standaard"'
bevat "het verslag noemt de verdeelregel" 'blijft staan: verdeelregel team standaard: soort "caseload", in het bestand "geen"'
bevat "het verslag noemt het team van een wijk (R-082)" 'blijft staan: wijkteam 999701: team "wijkteam", in het bestand "standaard"'
bevat "het verslag noemt de signaalgrens" 'blijft staan: signaalgrens wmo-beslissen: dagen 8, in het bestand 7'
bevat "het verslag noemt de controle" 'blijft staan: controle toets: '
bevat "het verslag noemt het beleid voor bijzondere bijstand (R-080)" 'blijft staan: parameter draagkrachtpercentage/2027-01-01: waarde 3000, in het bestand 4000'
bevat "tien verschillen" "van de gemeente zelf 10"
geval "wat de gemeente zelf beheert, blijft staan" "$(alles)" "$daarna"
richt_in 0 polderveen "$map/later.json" --ook-wat-de-gemeente-beheert
bevat "de proef met de vlag voor een noodgeval" "zou toevoegen ondertekening wmo: "
bevat "ook het product" "zou toevoegen voorziening_product hulp-bij-het-huishouden: "
geval "na die proef is niets veranderd" "$(alles)" "$daarna"
richt_in 0 polderveen "$map/later.json" --voer-uit --ook-wat-de-gemeente-beheert
geval "met de vlag tekent de functie uit het bestand; wat er stond, staat er nog" "$(ondertekent)" \
  "$(node -p "JSON.parse(require('node:fs').readFileSync('$voorbeeld', 'utf8')).instelling.wmo.functie") 3"
geval "met de vlag gelden het aanbod en de teams uit het bestand; de twee eerdere producten staan er nog" "$(aanbod)" \
  "PH01 false 3 Aanbieder Polderveen (synthetisch), Team Wmo Polderveen, standaard"
geval "met de vlag verdeelt het team vanaf vandaag zoals in het bestand" \
  "$(sql_proef "select soort || ' ' || versie || ' ' || (geldt_van = (now() at time zone 'Europe/Amsterdam')::date) from verdeelregel where team = 'standaard' order by versie desc limit 1")" "geen 2 true"
geval "met de vlag heeft de wijk weer het team uit het bestand; wat er stond, staat er nog" \
  "$(sql_proef "select string_agg(team, ', ' order by id) from wijkteam where wijkcode = '999701'")" "standaard, wijkteam, standaard"
geval "met de vlag geldt vanaf vandaag de signaalgrens uit het bestand; wat er stond, staat er nog" \
  "$(sql_proef "select string_agg(dagen::text, ' ' order by id) from signaalgrens where termijn = 'wmo-beslissen'")" "7 8 7"
geval "met de vlag geldt het beleid uit het bestand weer; wat er stond, staat er nog" \
  "$(sql_proef "select string_agg(waarde::text, ' ' order by id) from parameter where naam = 'draagkrachtpercentage'")" "4000 3000 4000"
geval "met de vlag staat de toets vanaf vandaag uit, zoals in het bestand; dat hij aanstond, staat er nog" \
  "$(sql_proef "select string_agg(aan::text, ' ' order by id) from controle where controle = 'toets'")" "true false"
richt_in 0 polderveen "$map/later.json" --voer-uit
bevat "daarna is er geen verschil meer" "van de gemeente zelf 0"

echo "Wat niet kan:"
daarna=$(alles)
richt_in 1 polderveen "$(bestand_met domein "b.teams.push({ id: 'derde', naam: 'Derde team', domein: 'jeugd' }); b.instelling.jeugd.team = 'derde';
  b.teams[1].domein = 'wmo'")" --voer-uit
bevat "het domein van een team verandert nooit" "team jeugd is van jeugd; het domein van een team verandert nooit"
geval "niets veranderd" "$(alles)" "$daarna"
# Een fout van de database bij de voorlaatste wijziging: ook de eerste wijziging gaat terug.
sql_proef "create function proef_weigert() returns trigger language plpgsql as 'begin raise exception ''proef''; end'"
sql_proef "create trigger proef before insert on verdeelregel for each row execute function proef_weigert()"
richt_in 1 polderveen "$voorbeeld" --voer-uit --ook-wat-de-gemeente-beheert
bevat "een fout van de database halverwege" "inrichten afgebroken; er is niets veranderd"
geval "alles of niets" "$(alles)" "$daarna"

echo "De landelijke bedragen van Inkomen:"
daarna=$(alles)
normen 0 "$landelijk"
bevat "de proef noemt het bedrag en de bron" "zou toevoegen norm alleenstaande van 2027-01-01 tot en met 2027-06-30: € 1.448,05, bron B-076"
normen 2 "$voorbeeld" --voer-uit
normen 2 "$landelijk" --voeruit
node -e "const b = JSON.parse(require('node:fs').readFileSync('$landelijk', 'utf8')); b.normen[0].waarde = 1448.05; process.stdout.write(JSON.stringify(b))" >"$map/komma.json"
normen 2 "$map/komma.json" --voer-uit
geval "na de proef en drie geweigerde opdrachten is niets veranderd" "$(alles)" "$daarna"
normen 0 "$landelijk" --voer-uit
bevat "elk landelijk bedrag is toegevoegd" "klaar: toegevoegd 3, ongewijzigd 0"
normen 0 "$landelijk" --voer-uit
bevat "nog een keer: niets te doen" "klaar: toegevoegd 0, ongewijzigd 3"
sed 's/144805/144905/' "$landelijk" >"$map/correctie.json"
normen 0 "$map/correctie.json" --voer-uit
bevat "een correctie noemt wat er tot nu toe gold" "€ 1.449,05, bron B-076; vervangt 2027-01-01 tot en met 2027-06-30: € 1.448,05"
geval "het oude bedrag staat er nog, en elke rij heeft een auditregel" \
  "$(sql_proef "select string_agg(waarde::text, ' ' order by id) || ' ' || (select count(*) from audit where objecttype = 'parameter') from parameter where naam = 'norm alleenstaande'")" \
  "144805 144905 11"
richt_in 2 polderveen "$(bestand_met drempel "b.instelling.inkomen.beleid.push({ ...b.instelling.inkomen.beleid[0], naam: 'drempelbedrag' })")" --voer-uit
bevat "een gemeente vult geen landelijk bedrag in" "drempelbedrag is van niveau landelijk, niet gemeente"

echo "De bewaarde berekeningen narekenen:"
uitgang=0
uitvoer=$(node apps/api/dist/inkomen/narekenen-cli.js 2>&1) || uitgang=$?
geval "narekenen: uitgang" "$uitgang" 0
bevat "er is nog niets berekend" "polderveen: klaar: gelijk 0, anders 0"
geval "de ronde heeft een auditregel" "$(sql_proef "select actor || ' ' || doel from audit where objecttype = 'inkomensberekening'")" \
  "narekenaar berekeningen narekenen"
uitgang=0
node apps/api/dist/inkomen/narekenen-cli.js polderveen >"$map/narekenen.txt" 2>&1 || uitgang=$?
geval "narekenen met een argument: uitgang" "$uitgang" 2

echo "De wijken en adressen van het CBS:"
wijken() { # verwachte uitgang, argumenten; zet $uitvoer
  local verwacht="$1" uitgang=0
  shift
  uitvoer=$(node apps/api/dist/wijk/wijken-cli.js "$@" 2>&1) || uitgang=$?
  geval "wijken ${*#"$map/"}: uitgang" "$uitgang" "$verwacht"
}
adressen=infra/wijken/voorbeeld-adressen.csv
namen=infra/wijken/voorbeeld-wijken.csv
# Hierboven kreeg de gemeente een andere code; het voorbeeld met adressen gebruikt die van het inrichtingsbestand.
richt_in 0 polderveen "$voorbeeld" --voer-uit
inhoud() { sql_proef "select (select count(*) from adreswijk) || ' ' || (select string_agg(code || case when vervallen then ' vervallen' else '' end, ', ' order by code) from wijk) || ' ' || (select count(*) from wijktabel)"; }
daarna=$(alles)
wijken 0 polderveen "$adressen" "$namen" 2026-08-01
bevat "de proef leest alleen de adressen van de eigen gemeente" "klaar: zou inlezen 3 adressen in 2 wijken, peildatum 2026-08-01"
wijken 2 polderveen "$adressen" "$namen" 2026-02-30 --voer-uit
wijken 2 polderveen "$adressen" "$namen" 2026-08-01 --voeruit
wijken 2 polderveen "$namen" "$adressen" 2026-08-01 --voer-uit
wijken 2 polderveen "$map/geen.csv" "$namen" 2026-08-01 --voer-uit
wijken 2 elders "$adressen" "$namen" 2026-08-01 --voer-uit
geval "na de proef en vijf geweigerde opdrachten is niets veranderd" "$(alles)" "$daarna"
geval "en er staat geen tabel" "$(sql_proef "select count(*) from wijktabel")" 0
wijken 0 polderveen "$adressen" "$namen" 2026-08-01 --voer-uit
geval "de tabel staat er" "$(inhoud)" "3 999801, 999802 1"
wijken 0 polderveen "$adressen" "$namen" 2026-08-01 --voer-uit
bevat "nog een keer: niets te doen" "klaar: stond er al 3 adressen in 2 wijken"
sed '/;999802;/d; s/2026/2027/g' "$adressen" >"$map/adressen.csv"
sed '/^999802;/d; s/2026/2027/g' "$namen" >"$map/wijken.csv"
wijken 0 polderveen "$map/adressen.csv" "$map/wijken.csv" 2027-08-01 --voer-uit
bevat "een wijk die er niet meer in staat, vervalt, met een waarschuwing" "let op: wijk 999802 (Dijk) staat er niet meer in en vervalt"
geval "de nieuwe tabel vervangt de vorige; de vervallen wijk blijft bekend" "$(inhoud)" "2 999801, 999802 vervallen 2"
wijken 2 polderveen "$adressen" "$namen" 2026-08-01 --voer-uit
bevat "een oudere tabel weigert het" "die is nieuwer; er is niets veranderd"
geval "niets veranderd" "$(inhoud)" "2 999801, 999802 vervallen 2"
geval "elke keer inlezen heeft één auditregel, van de beheerrol" \
  "$(sql_proef "select string_agg(handeling || ' ' || object_id || ' ' || actortype || ' ' || doel, ', ' order by id) from audit where objecttype = 'wijktabel'")" \
  "inlezen 2026-08-01 beheer inrichting beheren, inlezen 2027-08-01 beheer inrichting beheren"

if [ "$fouten" -gt 0 ]; then
  echo "FOUT: $fouten van de gevallen klopt niet" >&2
  exit 1
fi
echo "Een nieuwe gemeente krijgt haar hele inrichting uit het bestand, en het bestand haalt nooit iets weg."
