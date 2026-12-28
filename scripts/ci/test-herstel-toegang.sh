#!/bin/bash
# Toetst dat niemand na een herstel bij een zaak kan waar hij er vlak vóór het herstel niet bij kon (AUD-005; ADR-0021,
# aanvulling 2026-12-23). Elke controle vraagt het aan de use cases van de API zelf, als app-rol, en telt niet alleen rijen
# (scripts/ci/herstel-toegang-proef.mjs). De back-up is van vóór de blokkade van een ouder, van vóór het einde van twee
# lidmaatschappen en van vóór het herverdelen van zaken; de gezagsbron loopt achter.
#   1. één herstel, met een onaangetaste ouder, teamleider en consulent, zaken die naar een ander team gingen, en een tweede gemeente
#      (GC-196, GC-197, GC-239);
#   2. nog een herstel uit dezelfde back-up: dezelfde toegang;
#   3. een blokkade bij een aanvraag die de back-up niet kent: weigeren, en alleen met een bevestiging per aanvraag door;
#   4. de zaken waren vóór het herstel kwijt: de audittrail zegt wie er niet meer bij mag, ook als het team wisselde;
#   5. een herstel uit een back-up van na het vorige, waarin een hersteam al een teamleider heeft: die krijgt er geen zaken bij;
#   6. een lege database: het herstel weet niet wie er vlak ervoor toegang had, en weigert tot de beheerder dat bevestigt.
# Altijd een eigen wegwerp-postgres. Vereist de gebouwde API (pnpm build) en de programma's van postgres
# (scripts/ci/herstel-proef.sh).
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/ci/herstel-proef.sh

[ -f apps/api/dist/database/herstel-cli.js ] || proef_fout "geen apps/api/dist/database/herstel-cli.js; eerst pnpm build"
unset DB_HOST PG_COMMANDO
proef_wegwerp_postgres
trap proef_wegwerp_stop EXIT # met de postgres verdwijnen ook de gemeenten en de back-up

fouten=0
geval() { # omschrijving, uitkomst, verwacht
  if [ "$2" = "$3" ]; then echo "ok: $1"; else echo "FOUT: $1: ${2:-niets}, verwacht ${3:-niets}"; fouten=$((fouten + 1)); fi
}
proef() { node scripts/ci/herstel-toegang-proef.mjs "$1" "$proef_gemeente"; }
meet() { nu=$(proef toegang) || proef_fout "de toegang meten"; }
is() { # vraag, verwacht antwoord; geeft alleen iets als het anders is
  local antwoord
  antwoord=$(sed -n "s/^$1: //p" <<<"$nu")
  [ "$antwoord" = "$2" ] || echo "$1: ${antwoord:-geen antwoord}; "
}
heeft() { # nummer van een zaak; geeft de consulent van nu
  sql_proef "select toegewezen_aan from melding where id = '$1' union all
    (select consulent from jeugdtoewijzing where aanvraag = '$1' order by nummer desc limit 1) union all
    (select consulent from inkomenstoewijzing where aanvraag = '$1' order by nummer desc limit 1)"
}
gemeld() { sed -n "s/^$proef_gemeente: $1//p" <<<"$uitvoer"; }
herstel() { # wat er verwacht wordt (gelukt of geweigerd), extra argumenten
  local verwacht="$1" uitkomst=gelukt
  uitvoer=$(proef_herstel "$bestand" "${@:2}") || uitkomst=geweigerd
  geval "het herstel is $verwacht" "$uitkomst" "$verwacht"
  if [ "$uitkomst" != "$verwacht" ]; then echo "$uitvoer"; fi
}
# Alles waar de toegang uit volgt, met het aantal auditregels apart: een weigering verandert hier niets aan.
stand() {
  sql_proef "select 'lid ' || team || ' ' || medewerker || ' ' || rol from teamlid
    union all select 'blokkade ' || row_to_json(b) from jeugdblokkade b
    union all select 'jeugd ' || row_to_json(t) from jeugdtoewijzing t
    union all select 'inkomen ' || row_to_json(t) from inkomenstoewijzing t
    union all select 'team ' || id from team
    union all select 'wmo ' || id || ' ' || team || ' ' || coalesce(toegewezen_aan, '-') from melding
    union all select 'aanvraag ' || id || ' ' || team from jeugdaanvraag order by 1"
}
audit_na() { # handeling, objecttype, na welk ID: de objecten, met een regel per auditregel van de beheerrol
  sql_proef "select string_agg(object_id, ' ' order by object_id) from audit where id > $3 and handeling = '$1'
    and objecttype = '$2' and actortype = 'beheer' and actor = current_user and doel = 'gegevens veiligstellen'"
}
audit_max() { sql_proef "select max(id) from audit"; }

laatste=$(proef_migraties | tail -1)
# Echte namen van testgemeenten: de testpersonen wonen daar (de nagebootste BRP). Het is een eigen, verse postgres.
proef_maak_gemeente heuvelstad
proef_migreer_tot "$laatste"
proef beginstand
heuvelstad_voor=$(stand)
heuvelstad_audit=$(audit_max)
proef_maak_gemeente vlietdorp
export GEMEENTEN="vlietdorp,heuvelstad"
proef_migreer_tot "$laatste"
proef beginstand

echo "== 0. Vóór de back-up"
meet
geval "Karolien mag, Ewald is geblokkeerd, Tess en Joost kunnen erbij" "$(is 'karolien leest' 'JA-1')$(is 'ewald leest' 'niets')\
$(is 'tess teamlijst jeugd' 'JA-1 JA-2 JA-3 JA-4')$(is 'joost opent JA-1' 'mag')$(is 'joost opent M-1' 'mag')\
$(is 'tess teamlijst inkomen' 'IA-1 IA-2')$(is 'joost opent IA-1' 'mag')$(is 'jasmijn opent IA-1' 'geweigerd')" ""
bestand="$proef_map/oud.dump"
proef_back_up "$bestand"
proef na-back-up
meet
voor="$nu"
stand_voor=$(stand)
max_voor=$(audit_max)
audit_tot() { sql_proef "select md5(string_agg(row_to_json(a)::text, '' order by id)) from audit a where id <= $1"; }
audit_voor=$(audit_tot "$max_voor")
geval "vlak vóór het herstel: iedereen heeft de toegang die na de back-up is vastgelegd" "$(is 'karolien leest' 'niets')\
$(is 'ewald leest' 'JA-3')$(is 'tess teamlijst jeugd' 'niets')$(is 'joost opent JA-1' 'geweigerd')$(is 'joost opent M-1' 'geweigerd')\
$(is 'jasmijn opent JA-1' 'mag')$(is 'tess teamlijst inkomen' 'niets')$(is 'joost opent IA-1' 'geweigerd')$(is 'jasmijn opent IA-1' 'mag')" ""

echo "== 1. Herstel uit de back-up van vóór die wijzigingen"
herstel gelukt
meet
geval "GC-196: de blokkade geldt nog en de opheffing ook, terwijl de bron nog 'eenhoofdig ouderlijk gezag' zegt" \
  "$(is 'karolien leest' 'niets')$(is 'besluit op JA-1' 'niet bevoegd')$(is 'ewald leest' 'JA-3')$(is 'edwina leest' 'JA-2')\
$(is 'besluit op JA-2' 'bevoegd')" ""
geval "GC-197: de oud-teamleider en de vorige consulent blijven buiten, de nieuwe consulent en de andere teamleider houden toegang" \
  "$(is 'tess teamlijst wmo' 'niets')$(is 'tess teamlijst jeugd' 'niets')$(is 'tess verdeelt JA-1' 'geweigerd')\
$(is 'joost opent M-1' 'geweigerd')$(is 'joost opent JA-1' 'geweigerd')$(is 'jasmijn opent M-1' 'mag')$(is 'jasmijn opent JA-1' 'mag')\
$(is 'tom teamlijst wmo' 'M-1 M-2')$(is 'tom verdeelt JA-1' 'mag') $(heeft 'M-1') $(heeft 'JA-1')" " jasmijn jasmijn"
geval "bij Inkomen net zo: de oud-teamleider en de vorige consulent blijven buiten, de nieuwe consulent houdt toegang" \
  "$(is 'tess teamlijst inkomen' 'niets')$(is 'tom teamlijst inkomen' 'IA-1 IA-2')$(is 'joost opent IA-1' 'geweigerd')\
$(is 'jasmijn opent IA-1' 'mag')$(is 'jasmijn opent IA-2' 'mag') $(heeft 'IA-1') $(heeft 'IA-2')" " jasmijn jasmijn"
ligt() { # nummer van een zaak, het team waar ze hoort te liggen; geeft niets als dat klopt
  local team
  team=$(sql_proef "select team from melding where id = '$1' union all select team from jeugdaanvraag where id = '$1'")
  [ "$team" = "$2" ] || echo "$1 ligt bij $team"
}
geval "GC-239: de zaken liggen bij het team van vlak ervoor; het oude team ziet ze niet, en Ilse houdt JA-4" \
  "$(ligt 'M-3' 'proef-oost')$(ligt 'JA-4' 'proef-jeugd-oost')$([ "$(heeft 'JA-4')" = 'ilse' ] || echo 'JA-4 is niet van ilse')\
$(is 'tom teamlijst wmo' 'M-1 M-2')$(is 'tom teamlijst jeugd' 'JA-1 JA-2 JA-3')" ""
geval "de toewijzing zonder reden na de overdracht aan een ander team is terug, ook als de rijen niet op volgorde staan" \
  "$(heeft 'M-3') $(sql_proef "select string_agg(soort || ' ' || coalesce(consulent, '-') || ' ' || coalesce(reden, 'zonder reden'), ', '
    order by tijdstip) from toewijzing where melding = 'M-3'")" \
  "ilse herverdelen joost zonder reden, ander team - hoort bij een ander team, herverdelen ilse zonder reden"
geval "het nieuwe team is terug, zonder leden, en staat op de lijst voor de beheerder" \
  "$(gemeld 'team terug zonder leden ' | tr '\n' ' ')$(sql_proef "select count(*) from teamlid where team like 'proef-%oost'")" \
  "proef-jeugd-oost proef-oost 0"
geval "geen enkele bevoegdheidscontrole geeft iets anders dan vlak vóór het herstel" "$(diff <(echo "$voor") <(echo "$nu") || true)" ""
geval "de stand is die van vlak ervoor, op de leden van na de back-up na" "$(diff <(echo "$stand_voor") <(stand) || true)" \
  "$(diff <(echo "$stand_voor") <(grep -vE '^lid .* (nadia|olga|ilse) ' <<<"$stand_voor") || true)"
geval "de geschiedenis van de Wmo-toewijzing is terug, met de reden" \
  "$(sql_proef "select string_agg(consulent || ' ' || reden, ',') from toewijzing where melding = 'M-1'")" "jasmijn uit dienst"

geval "het herstel meldt de teruggezette blokkades en opheffingen" "$(gemeld 'blokkades teruggezet ')" 2
geval "het herstel meldt de zaken waarvan de toewijzing terug is" "$(gemeld 'toewijzingen teruggezet ')" 6
geval "het herstel meldt de opnieuw beëindigde lidmaatschappen" "$(gemeld 'lidmaatschappen beëindigd ')" 7
geval "de controlelijst noemt wie de beheerder opnieuw moet toevoegen" \
  "$(gemeld 'lid opnieuw toevoegen ' | tr '\n' ',')" "proef-jeugd-oost ilse jeugdconsulent,proef-jeugd-oost olga jeugdteamleider,\
proef-klein nadia teamleider,proef-oost ilse consulent,proef-oost olga teamleider,proef-wmo nadia consulent,"
geval "de controlelijst noemt de teams zonder teamleider" "$(gemeld 'team zonder teamleider ' | tr '\n' ' ')" \
  "proef-jeugd-oost proef-klein proef-oost "
geval "geen naam, BSN of reden in de uitvoer" "$(grep -ciE 'karolien|ewald|kyona|esmee|[0-9]{9}|uitspraak|onduidelijk' <<<"$uitvoer" || true)" 0
geval "een auditregel per teruggezette blokkade" "$(audit_na 'blokkade teruggezet na herstel' jeugdaanvraag "$max_voor")" JA-1
geval "een auditregel per teruggezette opheffing" "$(audit_na 'opheffing van blokkade teruggezet na herstel' jeugdaanvraag "$max_voor")" JA-3
geval "een auditregel per Jeugdzaak met een teruggezette toewijzing" \
  "$(audit_na 'toewijzing teruggezet na herstel' jeugdaanvraag "$max_voor")" "JA-1 JA-3 JA-4"
geval "een auditregel per melding met een teruggezette toewijzing" \
  "$(audit_na 'toewijzing teruggezet na herstel' melding "$max_voor")" "M-1 M-3"
geval "een auditregel per aanvraag van Inkomen met een teruggezette toewijzing" \
  "$(audit_na 'toewijzing teruggezet na herstel' inkomensaanvraag "$max_voor")" "IA-1"
geval "elk opnieuw beëindigd lidmaatschap staat in de geschiedenis en in de audit, met het doel van R-023" "$(sql_proef "select
    (select count(*) from teamlid_geschiedenis where soort = 'verwijderen' and actortype = 'beheer') || ' ' ||
    (select count(*) from audit where id > $max_voor and objecttype = 'teamlid' and handeling = 'verwijderen'
      and actortype = 'beheer' and doel = 'toegang inrichten')")" "7 7"
geval "een auditregel raadplegen per getoond team" "$(audit_na raadplegen team "$max_voor")" \
  "proef-jeugd-oost proef-klein proef-oost proef-wmo"
geval "de audittrail is alleen gegroeid: elke regel van ervoor staat er nog, met dezelfde inhoud" "$(audit_tot "$max_voor")" "$audit_voor"
proef_gemeente=heuvelstad
geval "de tweede gemeente is niet veranderd" "$(diff <(echo "$heuvelstad_voor") <(stand) || true)$(audit_max)" "$heuvelstad_audit"
proef_gemeente=vlietdorp

echo "== 2. Nog een keer, uit dezelfde back-up"
stand_voor=$(stand)
herstel gelukt
meet
geval "dezelfde toegang" "$(diff <(echo "$voor") <(echo "$nu") || true)" ""
geval "precies dezelfde stand: geen blokkade, toewijzing of lid erbij of eraf" "$(diff <(echo "$stand_voor") <(stand) || true)" ""
geval "niemand om opnieuw toe te voegen" "$(gemeld 'lid opnieuw toevoegen ')" ""

echo "== 3. Een blokkade bij een aanvraag van na de back-up"
proef nieuwe-aanvragen
stand_voor=$(stand)
max_voor=$(audit_max)
herstel geweigerd
geval "het herstel noemt alleen de aanvraag waarvan de blokkade nergens heen kan" \
  "$(grep -oE '\bJA-[0-9]+' <<<"$uitvoer" | sort -u | tr '\n' ' ')" "JA-8 "
geval "er is niets veranderd" "$(diff <(echo "$stand_voor") <(stand) || true)" ""
geval "alleen de raadpleging van dat nummer staat in de audit" \
  "$(audit_na raadplegen jeugdaanvraag "$max_voor") $(sql_proef "select count(*) from audit where id > $max_voor")" "JA-8 1"
herstel geweigerd --blokkade-vervalt=JA-9
herstel gelukt --blokkade-vervalt=JA-8
meet
geval "de blokkade van JA-9 geldt voor dezelfde ouder en hetzelfde kind, nu bij JA-2" \
  "$(is 'edwina leest' 'niets')$(is 'besluit op JA-2' 'niet bevoegd')" ""
geval "de vervallen blokkade is gemeld en staat in de audit" \
  "$(gemeld 'blokkades vervallen ') $(audit_na 'blokkade vervallen bij herstel' jeugdaanvraag "$max_voor")" "1 JA-8"
geval "de rest is gelijk gebleven" "$(is 'karolien leest' 'niets')$(is 'ewald leest' 'JA-3')$(is 'joost opent JA-1' 'geweigerd')" ""

echo "== 4. De zaken waren vóór het herstel kwijt"
sql_proef "set client_min_messages = warning; truncate melding, jeugdaanvraag, inkomensaanvraag cascade" >/dev/null
max_voor=$(audit_max)
herstel gelukt
meet
geval "de zaken zijn terug en de audittrail houdt dicht wat dicht was" "$(is 'karolien leest' 'niets')$(is 'besluit op JA-1' 'niet bevoegd')\
$(is 'tom teamlijst jeugd' 'JA-1 JA-2 JA-3')$(is 'tom teamlijst wmo' 'M-1 M-2')$(is 'joost opent JA-1' 'geweigerd')\
$(is 'joost opent M-1' 'geweigerd')$(is 'tom teamlijst inkomen' 'IA-1 IA-2')$(is 'joost opent IA-1' 'geweigerd')$(is 'jasmijn opent IA-2' 'mag')" ""
geval "een opheffing uit de audittrail heft niets op: dat doet de consulent opnieuw" "$(is 'ewald leest' 'niets')" ""
geval "de teamleider wijst opnieuw toe wat na de back-up naar een ander ging" \
  "$(gemeld 'toewijzing nagaan ' | sort | tr '\n' ' ')" "IA-1 JA-1 JA-3 JA-4 M-1 M-3 "
geval "een zaak die naar een ander team ging, ligt bij een team zonder leden: het team van de back-up kan er niet bij" \
  "$(ligt 'M-3' 'na-herstel-wmo')$(ligt 'JA-4' 'na-herstel-jeugd')$(gemeld 'team zonder teamleider ' | tr '\n' ' ')" \
  "na-herstel-jeugd na-herstel-wmo proef-klein "
geval "een zaak die na de back-up niet verhuisde, houdt haar consulent" \
  "$(sql_proef "select toegewezen_aan from melding where id = 'M-2'")" jasmijn
geval "een auditregel per ingetrokken toewijzing" "$(audit_na 'toewijzing ingetrokken na herstel' jeugdaanvraag "$max_voor") \
$(audit_na 'toewijzing ingetrokken na herstel' melding "$max_voor") $(audit_na 'toewijzing ingetrokken na herstel' inkomensaanvraag "$max_voor")" \
  "JA-1 JA-3 JA-4 M-1 M-3 IA-1"

echo "== 5. Het hersteam van het vorige herstel heeft intussen een teamleider"
sql_proef "insert into teamlid (team, medewerker, rol) values ('na-herstel-wmo', 'olga', 'teamleider'),
  ('na-herstel-jeugd', 'olga', 'jeugdteamleider')" >/dev/null
later="$proef_map/later.dump"
proef_back_up "$later"
proef naar-west
sql_proef "set client_min_messages = warning; truncate melding, jeugdaanvraag, inkomensaanvraag cascade" >/dev/null
max_voor=$(audit_max)
eerste="$bestand" bestand="$later"
herstel gelukt
geval "GC-239: de zaken met een onbekend team liggen bij een nieuw team; Olga houdt wat zij had en krijgt er niets bij" \
  "$(ligt 'M-3' 'na-herstel-wmo')$(ligt 'JA-4' 'na-herstel-jeugd')$(ligt 'M-2' 'na-herstel-wmo-2')$(ligt 'JA-2' 'na-herstel-jeugd-2')\
$(sql_proef "select string_agg(team || ' ' || medewerker, ', ' order by team) from teamlid where team like 'na-herstel-%'")" \
  "na-herstel-jeugd olga, na-herstel-wmo olga"
geval "de nieuwe teams hebben een eigen naam, en staan op de lijst van teams zonder teamleider" \
  "$(sql_proef "select string_agg(naam, ', ' order by naam) from team where id like 'na-herstel-%-2'"); $(gemeld 'team zonder teamleider ' |
    tr '\n' ' ')" \
  "Na herstel: team nagaan (Jeugd 2), Na herstel: team nagaan (Wmo 2); na-herstel-jeugd-2 na-herstel-wmo-2 "
bestand="$eerste"
proef inkomen-opnieuw
herstel gelukt
meet
geval "heeft de back-up met hetzelfde nummer een andere consulent, dan geldt wie de aanvraag vlak ervoor had" \
  "$(is 'joost opent IA-1' 'geweigerd')$(is 'jasmijn opent IA-1' 'mag')$(sql_proef "select string_agg(nummer || ' ' || consulent || ' ' ||
    coalesce(reden, '-'), ', ' order by nummer) from inkomenstoewijzing where aanvraag = 'IA-1'")" "1 joost -, 2 jasmijn anders"

echo "== 6. Een lege database"
sql_beheer postgres "drop database gemeente_vlietdorp with (force)"
sql_beheer postgres "create database gemeente_vlietdorp"
proef_migreer_tot "$laatste"
herstel geweigerd
geval "het herstel zegt dat het niet weet wie er toegang had" "$(grep -c -- '--toegang-uit-back-up' <<<"$uitvoer")" 1
geval "de database is nog leeg, op het standaardteam van de migraties na" "$(stand)" "team standaard"
# Ook het vernietigingsregister ontbreekt hier (AUD-038): dat vraagt een eigen bevestiging. Zie test-herstel-register.sh.
herstel geweigerd --toegang-uit-back-up
herstel gelukt --toegang-uit-back-up --zonder-volledig-register
meet
geval "met de bevestiging geldt de toegang uit de back-up" "$(is 'karolien leest' 'JA-1')\
$(is 'tess teamlijst jeugd' 'JA-1 JA-2 JA-3 JA-4')\
$(is 'joost opent M-1' 'mag')" ""
geval "en dat staat in de audit" "$(sql_proef "select count(*) from audit where handeling = 'toegang uit de back-up na herstel'
  and objecttype = 'database' and actortype = 'beheer'")" 1

[ "$fouten" = 0 ] || { echo "$fouten fout(en)"; exit 1; }
echo "Na een herstel kan niemand bij een zaak waar hij er vlak ervoor niet bij kon."
