#!/bin/bash
# Toetst dat een herstel een hele zaak terugbrengt, van de Wmo en van Jeugd (AUD-040; LES-0010; ADR-0021). Een wegwerpgemeente
# krijgt van elk domein één synthetische zaak met een rij in elke tabel. Daarna: back-up, alles van de zaken weg, herstel met
# herstel-cli, en per tabel dezelfde rijen als ervoor.
# De toets bewaakt zichzelf: elke tabel van het schema heeft een rij in de proef, of staat hieronder met een reden. Komt er met
# een migratie een tabel bij, dan faalt `pnpm controle` tot de proef die tabel raakt. Dat de controle een ongedekte tabel onder
# jeugdaanvraag echt weigert, toetst dit script ook, met een tabel die alleen in de wegwerpgemeente bestaat.
# Vereist de gebouwde API (pnpm build) en de programma's van postgres (zie scripts/ci/herstel-proef.sh).
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/ci/herstel-proef.sh
. scripts/cluster/herstelzaken.sh

UITGEZONDERD="bewaarcategorie|Inrichting uit een migratie, hoogstens één rij per domein; hangt niet aan een zaak
kysely_migration|Van de migraties; test-herstel-schema.sh toetst de stand na het herstel
kysely_migration_lock|Van de migraties; hangt niet aan een zaak
te_vernietigen_object|Het herstel bewaart de stand van ervoor; test-herstel-schema.sh, geval 7
vernietigingsoordeel|Het herstel bewaart de stand van ervoor; test-herstel-schema.sh, geval 7
vernietigingsverklaring|Het herstel bewaart de stand van ervoor; test-herstel-schema.sh, geval 7"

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

# De inrichting waar de zaken naar verwijzen. Kleine letters: een voorziening en een aanbieder mogen niet anders.
inrichting_sql() { # merkteken
  local m="$1"
  cat <<SQL
insert into aanbieder (id, naam, agb_code) values ('$m-ab', 'Proefaanbieder', '00000009');
insert into voorziening (id, naam) values ('$m-vz', 'Proefvoorziening');
insert into voorziening_product (voorziening, aanbieder, categorie, code) values ('$m-vz', '$m-ab', '02', 'PROEF');
insert into jeugdproduct (voorziening, aanbieder, categorie, code) values ('jeugdhulp-ambulant', '$m-ab', '45', 'PROEF');
insert into team (id, naam) values ('$m-T', 'Proefteam Wmo'), ('$m-T0', 'Proefteam Wmo van eerst');
insert into medewerker (id, weergavenaam) values ('$m-U1', 'Proefmedewerker Synthetisch');
insert into teamlid (team, medewerker, rol) values ('$m-T', '$m-U1', 'consulent');
insert into ooit_ingelogd (medewerker) values ('$m-U1');
insert into afwezigheid (medewerker, van, tot_en_met) values ('$m-U1', '2027-01-04', '2027-01-08');
insert into verdeelregel (id, versie, team, soort) values ('$m-R', 1, '$m-T', 'wijk');
insert into verdeelregel_wijk (regel, versie, wijkcode, consulent) values ('$m-R', 1, 'WK051801', '$m-U1');
insert into gemeente_instelling (toets, functie, wmo_team) values ('altijd', '$m-functie', '$m-T');
insert into nagebootste_gezagsbron_aanwijzing (kind, antwoord, gezagsdragers) values ('Lg01_1', 'niet te bepalen', '{$m-X}');
SQL
}

# Eén Wmo-zaak met een rij in elke tabel die aan melding hangt.
wmozaak_sql() { # merkteken
  local m="$1"
  cat <<SQL
insert into herkomst (id, soort) values ('$m-H', 'invoer');
insert into persoon (id, achternaam, gegevens_herkomst) values ('$m-P', 'Proefpersoon', '$m-H'), ('$m-P2', 'Proefpersoon', '$m-H');
insert into melding (id, meldingsdatum, toegewezen_aan, status, team, hulpvraag, inzending)
  values ('$m-M', '2027-01-11', '$m-U1', 'afgerond', '$m-T', 'Synthetische hulpvraag', gen_random_uuid());
insert into betrokkenheid (melding, persoon, rol, koppelgrond, koppelherkomst) values ('$m-M', '$m-P', 'cliënt', 'zonder BSN', '$m-H');
insert into toewijzing (melding, consulent, tijdstip, soort, verdeelregel, verdeelregel_versie, actor)
  values ('$m-M', '$m-U1', '2027-01-11T09:00:00Z', 'verdeelregel', '$m-R', 1, 'verdeling');
insert into toewijzing (melding, tijdstip, soort, van_team, naar_team, reden, actor)
  values ('$m-M', '2027-01-11T08:45:00Z', 'ander team', '$m-T0', '$m-T', 'hoort bij een ander team', '$m-U0');
insert into signaal (melding, team, reden, tijdstip) values ('$m-M', '$m-T', 'niemand beschikbaar', '2027-01-11T09:00:00Z');
insert into contactmoment (id, kanaal, onderwerp, tijdstip, persoon, vastgelegd_door)
  values ('$m-C', 'telefoon', 'algemene voorziening', '2027-01-11T08:00:00Z', '$m-P', '$m-U1');
insert into contactmomentmelding (contactmoment, melding, geregistreerd_door, tijdstip)
  values ('$m-C', '$m-M', '$m-U1', '2027-01-11T08:30:00Z');
insert into instemming_portaal (persoon, tijdstip, herkomst) values ('$m-P', '2027-01-11T09:00:00Z', 'melden in het portaal');
insert into kennisgevingvoorkeur (id, persoon, adres, wil_kennisgeving, tijdstip)
  values ('$m-VK', '$m-P', 'proef@example.org', true, '2027-01-11T09:00:00Z');
insert into document (id, melding, soort, herkomst, onderwerp, mediatype, grootte, sha256, objectsleutel, objectversie,
    toegevoegd_door, toegevoegd_op, inzending)
  values ('$m-D', '$m-M', 'offerte', 'consulent', 'Synthetische offerte', 'application/pdf', 10, repeat('a', 64), '$m-sleutel',
    'v1', '$m-U1', '2027-01-12T09:00:00Z', gen_random_uuid());
insert into documentvrijgave (document, vrijgegeven_door, tijdstip) values ('$m-D', '$m-U1', '2027-01-12T10:00:00Z');
insert into verslag (id, melding) values ('$m-V', '$m-M');
insert into verslagconcept (verslag, bijgewerkt, bijgewerkt_door) values ('$m-V', '2027-01-20T09:00:00Z', '$m-U1');
insert into conceptonderwerp (verslag, letter, inhoud) values ('$m-V', 'a', 'Synthetisch');
insert into verslagversie (verslag, versie, verstrekt_op, verstrekt_aan, verstrekt_door) values
  ('$m-V', 1, '2027-01-21T09:00:00Z', '$m-P', '$m-U1'), ('$m-V', 2, '2027-01-25T09:00:00Z', '$m-P', '$m-U1');
insert into versieonderwerp (verslag, versie, letter, inhoud) values ('$m-V', 1, 'a', 'Synthetisch'), ('$m-V', 2, 'a', 'Anders');
insert into reactie (verslag, versie, persoon, tijdstip, over_verslag, over_oplossing, over_aanvraag)
  values ('$m-V', 2, '$m-P', '2027-01-26T09:00:00Z', 'klopt', 'eens', 'wil aanvragen');
insert into correctieverzoek (id, verslag, versie, persoon, tekst, ingediend_op, inzending)
  values ('$m-CV', '$m-V', 1, '$m-P', 'Synthetisch', '2027-01-22T09:00:00Z', gen_random_uuid());
insert into correctieafhandeling (correctieverzoek, verslag, uitkomst, nieuwe_versie, afgehandeld_door, tijdstip)
  values ('$m-CV', '$m-V', 'verwerkt', 2, '$m-U1', '2027-01-25T09:00:00Z');
insert into taak (id, soort, melding, persoon, kandidaat) values ('$m-TK', 'mogelijke dubbele persoon', '$m-M', '$m-P', '$m-P2');
insert into taakafhandeling (taak, afgehandeld_door, tijdstip) values ('$m-TK', '$m-U1', '2027-01-13T09:00:00Z');
insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
  values ('$m-A', '$m-M', '$m-vz', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z');
insert into conceptbeschikking (aanvraag, volgnummer, motivering, ingangsdatum, einddatum, omvang_volume, omvang_eenheid,
    omvang_frequentie, opgeslagen_door, opgeslagen_op)
  values ('$m-A', 1, 'Synthetisch', '2027-03-01', '2028-02-29', 120, 'minuut', 'per week', '$m-U1', '2027-02-09T09:00:00Z');
insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
  values ('$m-A', 1, 2, '$m-U1', '2027-02-09T10:00:00Z');
insert into toets (aanvraag, volgnummer, uitkomst, getoetst_door, getoetst_op)
  values ('$m-A', 1, 'goedgekeurd', '$m-U2', '2027-02-10T09:00:00Z');
insert into beschikking (aanvraag, volgnummer, inhoud, sjabloonversie, toets, kanaal, dagtekening, vastgesteld_op, vastgesteld_door)
  values ('$m-A', 1, '{"synthetisch": true}', 'proef', 'altijd', 'post', '2027-02-15', '2027-02-15T10:00:00Z', '$m-U3');
insert into beschikking_verzending (aanvraag, verzonden_op, actor, tijdstip)
  values ('$m-A', '2027-02-16', '$m-U1', '2027-02-17T10:00:00Z');
insert into aanvraagintrekking (aanvraag, ingetrokken_op, weg, actor, tijdstip)
  values ('$m-A', '2027-02-10', 'brief', '$m-U1', '2027-02-17T10:00:00Z');
insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, bezwaar_tot) values
  ('$m-B', '$m-P', '$m-M', 'beschikking', '{"synthetisch": true}', '2027-02-15T10:00:00Z', '2027-03-29'),
  ('$m-B2', '$m-P', null, 'voorkeur opnieuw instellen', '{"synthetisch": true}', '2027-02-15T10:00:00Z', null);
insert into kennisgevingverzending (bericht, tijdstip, uitkomst, voorkeur)
  values ('$m-B', '2027-02-15T10:01:00Z', 'verstuurd', '$m-VK');
insert into kennisgeving_opnieuw_instellen (persoon, voorkeur, bericht, tijdstip)
  values ('$m-P', '$m-VK', '$m-B2', '2027-02-15T10:00:00Z');
insert into nagebootste_keten_aanwijzing (aanvraag, gedrag) values ('$m-A', 'goedkeuren');
insert into toewijzing_aanbieder (id, aanvraag, melding, toewijzingsnummer, aanbieder, categorie, code, toegewezen_op, ingangsdatum,
    einddatum, omvang_volume, omvang_eenheid, omvang_frequentie)
  values ('$m-TA', '$m-A', '$m-M', nextval('toewijzingsnummer_reeks'), '$m-ab', '02', 'PROEF', '2027-02-15T10:00:00Z',
    '2027-03-01', '2028-02-29', 120, 'minuut', 'per week');
insert into uitgaand_bericht (id, toewijzing, soort, identificatie, dagtekening, aanleiding, inhoud, gemaakt_op)
  values ('$m-UB', '$m-TA', 'WMO301', nextval('berichtidentificatie_reeks')::text, '2027-02-15', 'bekendmaking', '<proef/>',
    '2027-02-15T10:00:00Z');
insert into verzendpoging (bericht, volgnummer, tijdstip, uitkomst) values ('$m-UB', 1, '2027-02-15T10:02:00Z', 'aangenomen');
insert into retourbericht (bericht, uitkomst, identificatie_retour, dagtekening_retour, ontvangen_op)
  values ('$m-UB', 'goedgekeurd', 'PROEF', '2027-02-15', '2027-02-15T10:03:00Z');
SQL
}

proef_maak_gemeente
proef_migreer_tot "$(proef_migraties | tail -1)"
m="proef-$(proef_willekeurig)"
# Eén transactie: geen halve zaak. inrichting_sql zet de aanbieder neer die ook de Jeugdzaak gebruikt.
sql_proef "$(inrichting_sql "$m")$(wmozaak_sql "$m")$(jeugdzaak_sql "$m" "$m-ab")" >/dev/null

echo "== Welke tabellen raakt de proef?"
voor=$(sql_proef "$(rijen_per_tabel_sql "$m")")
onder_jeugd=$(sql_proef "$(rijen_per_tabel_sql "$m" jeugdaanvraag)" | cut -d' ' -f1)
onder_wmo=$(sql_proef "$(rijen_per_tabel_sql "$m" melding)" | cut -d' ' -f1)
echo "   Jeugd, onder jeugdaanvraag ($(wc -l <<<"$onder_jeugd" | tr -d ' ')): $(tr '\n' ' ' <<<"$onder_jeugd")"
echo "   Wmo, onder melding ($(wc -l <<<"$onder_wmo" | tr -d ' ')): $(tr '\n' ' ' <<<"$onder_wmo")"
echo "   overig: $(cut -d' ' -f1,2 <<<"$voor" | grep -v ' 0$' | cut -d' ' -f1 | grep -vxF -f <(printf '%s\n' "$onder_jeugd" "$onder_wmo") | tr '\n' ' ')"
echo "   uitgezonderd, met reden:"
sed 's/^\([^|]*\)|/     \1: /' <<<"$UITGEZONDERD"
ongedekt=$(ongedekte_tabellen "$voor" "$UITGEZONDERD")
geval "elke tabel heeft een rij in de proef of is met een reden uitgezonderd (LES-0010)" "$ongedekt" ""
[ -z "$ongedekt" ] || echo "   Zet een rij in die tabel neer: voor Jeugd in jeugdzaak_sql (scripts/cluster/herstelzaken.sh), voor de Wmo in dit script."

echo "== Back-up, de zaken weg, herstel"
bestand="$proef_map/zaken.dump"
proef_back_up "$bestand"
sql_proef "set client_min_messages = warning; truncate melding, jeugdaanvraag, persoon cascade" >/dev/null
geval "de zaken en de personen zijn weg vóór het herstel" \
  "$(sql_proef "select (select count(*) from melding) + (select count(*) from jeugdaanvraag) + (select count(*) from persoon)
    + (select count(*) from jeugdblokkade) + (select count(*) from beschikking)")" 0
uitvoer=$(proef_herstel "$bestand") || { echo "$uitvoer"; geval "het herstel lukt" mislukt gelukt; }
na=$(sql_proef "$(rijen_per_tabel_sql "$m")")
geval "elke tabel heeft na het herstel dezelfde rijen, met dezelfde inhoud" "$(diff <(echo "$voor") <(echo "$na") || true)" ""
geval "de app-rol leest de Jeugdzaak na het herstel" \
  "$(pg psql -X -q -t -A -U "app_$proef_gemeente" -d "gemeente_$proef_gemeente" \
    -c "select count(*) from jeugdaanvraag a join jeugdblokkade b on b.aanvraag = a.id" 2>&1)" 2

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

[ "$fouten" = 0 ] || { echo "$fouten fout(en)"; exit 1; }
echo "Een herstel brengt een hele zaak van de Wmo en van Jeugd terug, en de proef mist geen tabel."
