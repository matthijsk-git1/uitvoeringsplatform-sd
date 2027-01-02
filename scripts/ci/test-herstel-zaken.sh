#!/bin/bash
# Toetst dat een herstel een hele zaak terugbrengt, van de Wmo, van Jeugd en van Inkomen (AUD-040; LES-0010; ADR-0021). Een wegwerpgemeente
# krijgt van elk domein één synthetische zaak met een rij in elke tabel. Daarna: back-up, alles van de zaken weg, herstel met
# herstel-cli, en per tabel dezelfde rijen als ervoor.
# De toets bewaakt zichzelf: elke tabel van het schema heeft een rij in de proef, of staat hieronder met een reden. Komt er met
# een migratie een tabel bij, dan faalt `pnpm controle` tot de proef die tabel raakt. Dat de controle een ongedekte tabel onder
# jeugdaanvraag echt weigert, toetst dit script ook, met een tabel die alleen in de wegwerpgemeente bestaat.
# Vereist de gebouwde API (pnpm build) en de programma's van postgres (zie scripts/ci/herstel-proef.sh).
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/ci/herstel-proef.sh
. scripts/ci/proefzaken.sh
. scripts/cluster/herstelzaken.sh

UITGEZONDERD="adreswijk|De wijken en adressen uit het bestand van het CBS (R-081), zonder merkteken van de proef; hangt niet aan een zaak; hieronder apart vergeleken
betaalafhandeling|Alleen bij een geweigerde betaling, en die van de proef is uitgevoerd; test-herstel-schema.sh, geval 8
betaalhervatting|Hoort bij een herstel, niet bij een zaak; test-herstel-schema.sh, geval 8
betaallijst|Hoort bij een herstel, niet bij een zaak; test-herstel-schema.sh, geval 8
betaalstop|Hoort bij een herstel, niet bij een zaak; test-herstel-schema.sh, geval 8
betaalvergelijking|Hoort bij een herstel, niet bij een zaak; test-herstel-schema.sh, geval 8
betaling_nagegaan|Hoort bij een herstel, niet bij een zaak; test-herstel-schema.sh, geval 8
bewaarcategorie|Inrichting uit een migratie, hoogstens één rij per domein en resultaat; hangt niet aan een zaak
gevonden_betaling|Hoort bij een herstel, niet bij een zaak; test-herstel-schema.sh, geval 8
gevonden_betaling_uitkomst|Hoort bij een herstel, niet bij een zaak; test-herstel-schema.sh, geval 8
controle|Inrichting, zonder tekst voor het merkteken van de proef; hangt niet aan een zaak; hieronder apart vergeleken
kysely_migration|Van de migraties; test-herstel-schema.sh toetst de stand na het herstel
kysely_migration_lock|Van de migraties; hangt niet aan een zaak
nagebootst_verzoekbericht|Wat de nagebootste aanbieder stuurde en nog niet is opgehaald (ADR-0058); hangt niet aan een zaak, en de ketenverzender haalt een rij meteen weg
parameter|Inrichting uit een bestand (ADR-0048); hangt niet aan een zaak
signaalgrens|Inrichting, zonder tekst voor het merkteken van de proef; hangt niet aan een zaak; hieronder apart vergeleken
te_vernietigen_object|Het herstel bewaart de stand van ervoor; test-herstel-schema.sh, geval 7
vernietigingsoordeel|Het herstel bewaart de stand van ervoor; test-herstel-schema.sh, geval 7
vernietigingsverklaring|Het herstel bewaart de stand van ervoor; test-herstel-schema.sh, geval 7
wijk|De wijken en adressen uit het bestand van het CBS (R-081), zonder merkteken van de proef; hangt niet aan een zaak; hieronder apart vergeleken
wijktabel|De wijken en adressen uit het bestand van het CBS (R-081), zonder merkteken van de proef; hangt niet aan een zaak; hieronder apart vergeleken"

[ -f apps/api/dist/database/herstel-cli.js ] || proef_fout "geen apps/api/dist/database/herstel-cli.js; eerst pnpm build"
# Altijd een eigen wegwerp-postgres, ook als DB_HOST gezet is.
unset DB_HOST PG_COMMANDO
proef_wegwerp_postgres
opruimen() {
  proef_ruim_gemeente_op
  proef_wegwerp_stop
}
trap opruimen EXIT

fouten=0
geval() { # omschrijving, uitkomst, verwacht
  if [ "$2" = "$3" ]; then echo "ok: $1"; else echo "FOUT: $1: $2, verwacht ${3:-niets}"; fouten=$((fouten + 1)); fi
}

proef_maak_gemeente
proef_migreer_tot "$(proef_migraties | tail -1)"
m="proef-$(proef_willekeurig)"
# Eén transactie: geen halve zaak. inrichting_sql zet de aanbieder neer die ook de Jeugdzaak gebruikt.
sql_proef "$(inrichting_sql "$m")$(wmozaak_sql "$m")$(jeugdzaak_sql "$m" "$m-ab")$(inkomenszaak_sql "$m")" >/dev/null

echo "== Welke tabellen raakt de proef?"
voor=$(sql_proef "$(rijen_per_tabel_sql "$m")")
onder_jeugd=$(sql_proef "$(rijen_per_tabel_sql "$m" jeugdaanvraag)" | cut -d' ' -f1)
onder_inkomen=$(sql_proef "$(rijen_per_tabel_sql "$m" inkomensaanvraag)" | cut -d' ' -f1)
onder_wmo=$(sql_proef "$(rijen_per_tabel_sql "$m" melding)" | cut -d' ' -f1)
echo "   Jeugd, onder jeugdaanvraag ($(wc -l <<<"$onder_jeugd" | tr -d ' ')): $(tr '\n' ' ' <<<"$onder_jeugd")"
echo "   Inkomen, onder inkomensaanvraag ($(wc -l <<<"$onder_inkomen" | tr -d ' ')): $(tr '\n' ' ' <<<"$onder_inkomen")"
echo "   Wmo, onder melding ($(wc -l <<<"$onder_wmo" | tr -d ' ')): $(tr '\n' ' ' <<<"$onder_wmo")"
echo "   overig: $(cut -d' ' -f1,2 <<<"$voor" | grep -v ' 0$' | cut -d' ' -f1 | grep -vxF -f <(printf '%s\n' "$onder_jeugd" "$onder_inkomen" "$onder_wmo") | tr '\n' ' ')"
echo "   uitgezonderd, met reden:"
sed 's/^\([^|]*\)|/     \1: /' <<<"$UITGEZONDERD"
ongedekt=$(ongedekte_tabellen "$voor" "$UITGEZONDERD")
geval "elke tabel heeft een rij in de proef of is met een reden uitgezonderd (LES-0010)" "$ongedekt" ""
[ -z "$ongedekt" ] || echo "   Zet een rij in die tabel neer: voor Jeugd en Inkomen in jeugdzaak_sql en inkomenszaak_sql (scripts/cluster/herstelzaken.sh), voor de Wmo in wmozaak_sql (scripts/ci/proefzaken.sh)."

echo "== Back-up, de zaken weg, herstel"
bestand="$proef_map/zaken.dump"
proef_back_up "$bestand"
sql_proef "set client_min_messages = warning; truncate melding, jeugdaanvraag, inkomensaanvraag, persoon cascade" >/dev/null
geval "de zaken en de personen zijn weg vóór het herstel" \
  "$(sql_proef "select (select count(*) from melding) + (select count(*) from jeugdaanvraag) + (select count(*) from persoon)
    + (select count(*) from jeugdblokkade) + (select count(*) from inkomensrekening) + (select count(*) from beschikking)")" 0
uitvoer=$(proef_herstel "$bestand") || { echo "$uitvoer"; geval "het herstel lukt" mislukt gelukt; }
na=$(sql_proef "$(rijen_per_tabel_sql "$m")")
geval "de signaalgrens van de gemeente geldt na het herstel nog (R-077)" \
  "$(sql_proef "select string_agg(termijn || ' ' || dagen, ',') from signaalgrens")" "wmo-onderzoek 21"
geval "de controle van de gemeente staat na het herstel nog aan (R-078)" \
  "$(sql_proef "select string_agg(controle || ' ' || aan, ',') from controle")" "toets true"
geval "de wijk bij een adres staat er na het herstel nog (R-081)" \
  "$(sql_proef "select a.postcode || ' ' || a.huisnummer || ' ' || w.naam || ' ' || t.peildatum from adreswijk a join wijk w on w.code = a.wijkcode, wijktabel t")" \
  "9998ZX 1 Proefwijk 2026-08-01"
geval "de wijk hoort na het herstel nog bij haar team (R-082)" \
  "$(sql_proef "select string_agg(wijkcode || ' ' || team, ',') from wijkteam")" "051801 $m-T"
geval "elke tabel heeft na het herstel dezelfde rijen, met dezelfde inhoud" "$(diff <(echo "$voor") <(echo "$na") || true)" ""
geval "de app-rol leest de Jeugdzaak na het herstel" \
  "$(pg psql -X -q -t -A -U "app_$proef_gemeente" -d "gemeente_$proef_gemeente" \
    -c "select count(*) from jeugdaanvraag a join jeugdblokkade b on b.aanvraag = a.id" 2>&1)" 2

geval "de rol van Inkomen leest haar zaak na het herstel, en de app-rol niet (ADR-0050)" \
  "$(for rol in inkomen app; do pg psql -X -q -t -A -U "${rol}_$proef_gemeente" -d "gemeente_$proef_gemeente" \
    -c "select count(*) from inkomensaanvraag join inkomensrekening on aanvraag = id" 2>&1 | grep -oE '^[0-9]+$|permission denied' || true; done | tr '\n' ' ')" \
  "1 permission denied "

echo "== De controle weigert wat ze moet weigeren (LES-0007)"
sql_proef "create table zelftoets_ongedekt (bericht text primary key references jeugduitgaandbericht (id))"
nu=$(sql_proef "$(rijen_per_tabel_sql "$m")")
geval "een nieuwe tabel onder jeugdaanvraag, via een andere tabel, zonder rij in de proef" \
  "$(ongedekte_tabellen "$nu" "$UITGEZONDERD")" "zelftoets_ongedekt: geen rij in de proef en niet uitgezonderd"
geval "dezelfde tabel, gevonden onder jeugdaanvraag" \
  "$(ongedekte_tabellen "$(sql_proef "$(rijen_per_tabel_sql "$m" jeugdaanvraag)")")" \
  "zelftoets_ongedekt: geen rij in de proef en niet uitgezonderd"
geval "een uitzondering zonder reden telt niet" "$(ongedekte_tabellen "$nu" "$UITGEZONDERD
zelftoets_ongedekt|")" "zelftoets_ongedekt: geen rij in de proef en niet uitgezonderd"
geval "een uitzondering met een reden telt" "$(ongedekte_tabellen "$nu" "$UITGEZONDERD
zelftoets_ongedekt|Een reden")" ""
geval "een uitzondering voor een tabel die de proef wel raakt" "$(ongedekte_tabellen "$voor" "$UITGEZONDERD
jeugdblokkade|Een reden")" "jeugdblokkade: uitgezonderd, maar de proef raakt haar wel"
geval "een uitzondering voor een tabel die niet bestaat" "$(ongedekte_tabellen "$voor" "$UITGEZONDERD
bestaat_niet|Een reden")" "bestaat_niet: uitgezonderd, maar de tabel bestaat niet"
sql_proef "drop table zelftoets_ongedekt"
# De oefening in het cluster ruimt alleen de eigen Jeugdzaak op.
sql_proef "$(jeugdzaak_weg_sql "$m")" >/dev/null
geval "jeugdzaak_weg_sql haalt de Jeugdzaak weg en laat de Wmo-zaak staan" \
  "$(sql_proef "$(rijen_per_tabel_sql "$m" jeugdaanvraag)" | grep -vc ' 0 ' || true) $(sql_proef "select count(*) from melding")" "0 1"

sql_proef "$(inkomenszaak_weg_sql "$m")" >/dev/null
geval "inkomenszaak_weg_sql haalt de zaak van Inkomen weg en laat de Wmo-zaak staan" \
  "$(sql_proef "$(rijen_per_tabel_sql "$m" inkomensaanvraag)" | grep -vc ' 0 ' || true) $(sql_proef "select count(*) from melding")" "0 1"

[ "$fouten" = 0 ] || { echo "$fouten fout(en)"; exit 1; }
echo "Een herstel brengt een hele zaak van de Wmo, van Jeugd en van Inkomen terug, en de proef mist geen tabel."
