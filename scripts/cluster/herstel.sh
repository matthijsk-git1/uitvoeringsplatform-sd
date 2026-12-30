#!/bin/bash
# Zet een back-up van back-up.sh terug in de database van één gemeente in het lokale cluster (ADR-0021). Ook een
# back-up van vóór de laatste migratie: het herstel zet hem terug en migreert daarna (aanvulling 2026-11-14,
# LES-0014, variant B). Vervangt de gegevens door de stand van de back-up, maar de audittrail groeit alleen
# (security.md, append-only; LES-0009):
#   - de audit gaat eerst op slot: een auditregel die de app tijdens het herstel schrijft, wacht tot het
#     herstel klaar is en gaat niet verloren (aanvulling 2026-11-13);
#   - auditregels van na de back-up blijven staan, ook als het schema sinds de back-up veranderde;
#   - wijkt een auditregel af van de back-up, dan staat de versie uit de back-up er weer en meldt
#     het script hoeveel regels dat zijn;
#   - het herstel zelf krijgt een auditregel, met de databaserol als actor, de stand van de back-up en de
#     migraties die het herstel draaide.
# Een voorkeur voor de kennisgeving per e-mail (adres, aan of uit; ADR-0031) die na de back-up veranderde,
# staat na het herstel weer zoals in de back-up. Het herstel zet die niet zelf terug. Het meldt wie het betreft:
# de personen met een auditregel 'kennisgeving instellen' die niet in de back-up staat. Alleen het persoons-ID,
# nooit een adres of BSN; per getoonde persoon een auditregel 'raadplegen' (besluit B8, LES-0009). Elk van hen krijgt in dezelfde transactie een bericht in het portaal en een markering:
# de kennisgever mailt niet tot de persoon de voorkeur opnieuw instelt (dreigingsmodel kennisgeving KG9; ADR-0031,
# aanvulling 2026-11-14).
# Niemand krijgt door een herstel meer toegang dan vlak ervoor (AUD-005; aanvulling 2026-12-23): blokkades van ouders en
# overgedragen zaken van na de back-up komen terug, en lidmaatschappen die na de back-up eindigden, eindigen opnieuw. Wie er na
# de back-up bij kwam, staat op een lijst: die voegt de beheerder zelf opnieuw toe. Twee keer weigert het herstel, tot de
# beheerder het bevestigt:
#   - een blokkade hoort bij een aanvraag die na de back-up ontstond, en kan dus niet terug: --blokkade-vervalt=<aanvraag>;
#   - de database kent deze back-up niet (leeg of opnieuw begonnen), en weet dus niet wat er daarna is ingetrokken:
#     --toegang-uit-back-up.
# In dat tweede geval weet de database ook niet welke zaken na de back-up zijn vernietigd. Het herstel leest dan het
# vernietigingsregister uit de objectopslag en vernietigt die zaken opnieuw (AUD-038; ADR-0041, aanvulling 2026-12-24). Ontbreekt
# het register, is het onvolledig of van een andere gemeente, dan weigert het herstel, tot de beheerder dat bevestigt:
# --zonder-volledig-register. Wat te doen na het verlies van een database: docs/draaiboeken/herstel-na-verlies.md.
#
# Zo gaat het:
#   1. pg_restore maakt in de postgres-pod eerst een SQL-bestand (/tmp, een emptyDir). Een kapotte back-up faalt
#      dan vóór er iets verandert.
#   2. Een back-up met COPY (van vóór --inserts in back-up.sh) weigert het script: node-pg kan geen COPY.
#   3. De SQL gaat via een pipe naar herstel-cli in een kortlevende pod (kubectl run -i --rm), met het image van
#      deploy/api op digest en de secrets en securityContext van de Job migratie (gedeeld.sh). herstel-cli doet
#      alles in één transactie, als beheerrol (apps/api/src/database/herstel.ts), en leest de SQL als stroom (AUD-006).
# Lukt het niet, ook bij een kapotte back-up of een migratie die faalt, dan blijft alles zoals het was. De andere
# gemeenten blijven ongemoeid. Een back-up van een andere gemeente weigert herstel-cli: op de grants (een rol van een
# andere gemeente) en op de audit (een auditregel van een andere gemeente); ADR-0021, aanvulling 2026-12-04. Gebruik:
#   bash scripts/cluster/herstel.sh <gemeente> <bestand> [--blokkade-vervalt=<aanvraag> ...] [--toegang-uit-back-up]
#     [--zonder-volledig-register]
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

GEBRUIK="gebruik: herstel.sh <gemeente> <bestand> [--blokkade-vervalt=<aanvraag> ...] [--toegang-uit-back-up] [--zonder-volledig-register]"
gemeente="${1:-}"
bestand="${2:-}"
[ -n "$gemeente" ] && [ -n "$bestand" ] || fout "$GEBRUIK"
for argument in "${@:3}"; do
  case "$argument" in
    --toegang-uit-back-up | --zonder-volledig-register) ;;
    --blokkade-vervalt=?*)
      # Alleen de tekens van een intern ID: het nummer komt in de argumenten van de pod.
      [[ "${argument#*=}" =~ ^[A-Za-z0-9._-]+$ ]] || fout "ongeldig nummer van een aanvraag: ${argument#*=}"
      ;;
    *) fout "$GEBRUIK" ;;
  esac
done
[ -s "$bestand" ] || fout "geen back-up in $bestand"
naam=$(basename "$bestand")
[[ "$naam" =~ ^[A-Za-z0-9._-]+$ ]] || fout "bestandsnaam alleen met letters, cijfers, punt, - en _: $naam"
controleer_context
controleer_gemeente "$gemeente"
image=$(api_image)

# 1. De SQL in de postgres-pod, alleen voor de eigenaar; weg als het script stopt.
achtervoegsel=$(od -An -N6 -tx1 /dev/urandom | tr -d ' \n')
sql="/tmp/herstel-$achtervoegsel.sql"
telling=$(mktemp "${tmp%/}/herstel.XXXXXX")
opruimen() {
  rm -f "$telling"
  in_postgres rm -f "$sql" >/dev/null 2>&1 || true
}
trap opruimen EXIT
in_postgres_invoer sh -c 'umask 077; pg_restore -f "$1"' _ "$sql" <"$bestand" ||
  fout "pg_restore van $bestand: geen geldige back-up; niets veranderd"

# 2. Geen COPY. grep geeft 1 als er geen regel is; dat is goed.
copy=$(in_postgres sh -c 'grep -c "^COPY .* FROM stdin;$" "$1" || true' _ "$sql")
[ "$copy" = 0 ] || fout "$bestand is een back-up met COPY, van vóór deze versie van back-up.sh; herstel-cli kan die niet
lezen. Niets veranderd. Maak eerst een nieuwe back-up met back-up.sh (die gebruikt --inserts)."

# Compleet in de postgres-pod? Dan komt een slot dat herstel-cli mist door de overdracht, en mag die opnieuw.
grootte=$(in_postgres sh -c 'tail -n 20 "$1" | grep -qx -- "-- PostgreSQL database dump complete" && wc -c <"$1"' _ "$sql" |
  tr -d ' ') || fout "de SQL van $bestand is niet compleet; niets veranderd"
[[ "$grootte" =~ ^[0-9]+$ ]] || fout "de grootte van de SQL van $bestand is onbekend; niets veranderd"

# 3. herstel-cli in een kortlevende pod. De SQL gaat via stdin; de uitvoer is per regel "<gemeente>: <tekst>". Komt het einde van
# de SQL niet aan (LES-0029), dan weigert herstel-cli en is er niets veranderd: dan opnieuw, in een nieuwe pod. Het slot beslist,
# niet de exitcode van de overdracht: anders heet een gelukt herstel mislukt als de verbinding na de laatste byte wegvalt.
# Als JSON-lijst, een per regel gelezen: jq leest een argument dat met -- begint anders als eigen optie.
argumenten=$(printf '%s\n' dist/database/herstel-cli.js "$gemeente" "$naam" "${@:3}" | jq -Rnc '[inputs]')
poging=1
while :; do
  pod="herstel-$gemeente-$achtervoegsel-$poging"
  pod="${pod//_/-}"
  overrides=$(herstelpod_overrides "$pod" "$image" "$argumenten")
  : >"$telling"
  if uitvoer=$({ stroom_uit_postgres "$sql" "$grootte" || true; } | tee >(wc -c >"$telling") |
    k -n "$NS" run "$pod" -i --rm --quiet --restart=Never --image="$image" --override-type=strategic --overrides="$overrides" 2>&1); then break; fi
  echo "$uitvoer" >&2 # kubectl en herstel-cli; herstel-cli logt alleen ID's en soorten fouten (ADR-0003)
  if [ "$poging" -ge "$POGINGEN" ] || ! grep -q "^$gemeente: .*niet compleet: het slot ontbreekt" <<<"$uitvoer"; then
    fout "herstel van gemeente_$gemeente uit $bestand; niets veranderd"
  fi
  for _ in 1 2 3 4 5 6 7 8 9 10; do [ -s "$telling" ] || sleep 0.1; done # wc kan net na de pipe klaar zijn
  echo "LET OP: poging $poging van $POGINGEN: het einde van de SQL kwam niet aan; $(tr -d ' \n' <"$telling") van $grootte bytes" \
    "kwamen uit de postgres-pod; opnieuw" >&2
  poging=$((poging + 1))
done
regel() { echo "$uitvoer" | sed -n "s/^$gemeente: $1//p"; } # de tekst na het begin
echo "$uitvoer" | grep -qx "$gemeente: herstel klaar" || {
  echo "$uitvoer" >&2
  fout "herstel van gemeente_$gemeente: geen bevestiging van herstel-cli"
}

stand_back_up=$(regel 'stand van de back-up ')
gemigreerd=$(regel 'gemigreerd ')
bewaard=$(regel 'bewaard ')
afwijkend=$(regel 'afwijkend ')
voorkeuren=$(regel 'voorkeur ')
opnieuw=$(regel 'opnieuw instellen ')
zonder_persoon=$(regel 'zonder persoon ')
echo "ok: gemeente_$gemeente teruggezet uit $bestand (stand van de back-up: $stand_back_up)"
if [ "$gemigreerd" != niets ]; then
  echo "ok: daarna gemigreerd: $gemigreerd"
fi
echo "ok: ${bewaard:-?} auditregel(s) van na de back-up bewaard, plus een auditregel voor dit herstel"
if [ "${afwijkend:-0}" != 0 ]; then
  echo "LET OP: $afwijkend auditregel(s) wijken af van de back-up; nu staat de versie uit de back-up er"
fi
hernummerd=$(regel 'hernummerd ')
if [ "${hernummerd:-0}" != 0 ]; then
  echo "ok: $hernummerd auditregel(s) van deze database hadden een nummer dat ook in de back-up staat; ze kregen een nieuw nummer"
fi
case "$(regel 'vernietigingsregister ')" in
  volledig) echo "ok: het vernietigingsregister gelezen; wat na de back-up is vernietigd, blijft vernietigd" ;;
  'niet volledig')
    echo "LET OP: hersteld zonder volledig vernietigingsregister, zoals bevestigd. Een zaak die na de back-up is vernietigd, kan"
    echo "terug zijn. Zoek na wat er vernietigd is, en laat die zaken opnieuw vernietigen."
    ;;
esac
reeksen=$(regel 'reeks verder ')
if [ -n "$reeksen" ]; then
  echo "LET OP: na de back-up zijn toewijzingen of berichten voor de aanbieder gemaakt; die zijn nu weg, maar de"
  echo "aanbieder kan ze hebben gekregen. De nummers worden niet opnieuw uitgegeven (reeks: $(echo "$reeksen" | tr '\n' ' ' | sed 's/ $//'))."
  echo "Ga na welke toewijzingen opnieuw nodig zijn (ADR-0038)."
fi
opnieuw_vernietigd=$(regel 'opnieuw vernietigd ')
if [ "${opnieuw_vernietigd:-0}" != 0 ]; then
  echo "LET OP: de back-up bevatte $opnieuw_vernietigd zaak/zaken die daarna zijn vernietigd. Het herstel heeft ze opnieuw"
  echo "vernietigd; de verklaringen van vernietiging en de oordelen staan er zoals vóór het herstel (R-036, ADR-0041)."
  echo "De back-up zelf bevat die zaken nog."
fi
opdrachten=$(regel 'betaalopdrachten bewaard ')
echo "LET OP: het betalen van bijzondere bijstand staat voor $gemeente stil (ADR-0049). Het betaaljournaal is gebleven, met ${opdrachten:-?} opdracht(en) van"
echo "na de back-up. De uitkeringsadministrateur gaat de betalingen na en zet het betalen weer aan."
if [ "$(regel 'betaaljournaal ')" != bekend ]; then
  echo "LET OP: de database kende de back-up niet. Het betaalproces leest de betalingen van na de back-up uit het financiële systeem. De uitkeringsadministrateur zegt van elk bij welke aanvraag ze hoort; pas dan kan het betalen weer aan."
fi
blokkades=$(regel 'blokkades teruggezet ')
toewijzingen=$(regel 'toewijzingen teruggezet ')
beeindigd=$(regel 'lidmaatschappen beëindigd ')
if echo "$uitvoer" | grep -qx "$gemeente: toegang uit de back-up"; then
  echo "LET OP: de database wist niet wat er na de back-up is ingetrokken. De toegang uit de back-up geldt, zoals bevestigd."
  echo "Loop de teams, de toewijzingen en de blokkades van ouders na."
else
  echo "ok: niemand heeft meer toegang dan vlak voor het herstel: ${blokkades:-?} blokkade(s) of opheffing(en) en de toewijzing"
  echo "van ${toewijzingen:-?} zaak/zaken teruggezet, ${beeindigd:-?} lidmaatschap(pen) opnieuw beëindigd"
fi
vervallen=$(regel 'blokkades vervallen ')
if [ "${vervallen:-0}" != 0 ]; then
  echo "LET OP: $vervallen blokkade(s) zijn vervallen, zoals bevestigd. Doet die ouder opnieuw een aanvraag, dan beslist de"
  echo "gezagsbron, tot de consulent opnieuw blokkeert."
fi
toevoegen=$(regel 'lid opnieuw toevoegen ')
if [ -n "$toevoegen" ]; then
  echo "LET OP: deze leden kwamen na de back-up in een team en staan er nu niet in. Klopt het nog, voeg ze dan opnieuw toe in"
  echo "het beheer (team, medewerker, rol); bestaat het team niet meer, maak dat dan eerst:"
  echo "$toevoegen" | sed 's/^/  - /'
fi
teams_terug=$(regel 'team terug zonder leden ')
if [ -n "$teams_terug" ]; then
  echo "LET OP: deze teams ontstonden na de back-up. Ze zijn terug omdat er een zaak bij ligt, maar zonder leden:"
  echo "$teams_terug" | sed 's/^/  - /'
fi
zonder_teamleider=$(regel 'team zonder teamleider ')
if [ -n "$zonder_teamleider" ]; then
  echo "LET OP: deze teams hebben nu geen teamleider; niemand kan er werk verdelen:"
  echo "$zonder_teamleider" | sed 's/^/  - /'
fi
nagaan=$(regel 'toewijzing nagaan ')
if [ -n "$nagaan" ]; then
  echo "LET OP: deze zaken gingen na de back-up naar een ander, en de database weet niet meer naar wie. Niemand heeft ze nu; de"
  echo "teamleider wijst ze opnieuw toe. Ligt een zaak bij het team 'Na herstel: team nagaan', wijs daar dan eerst een teamleider voor"
  echo "aan in het beheer; die draagt haar over aan het goede team:"
  echo "$nagaan" | sed 's/^/  - /'
fi
if [ -n "$voorkeuren" ]; then
  echo "LET OP: $(echo "$voorkeuren" | wc -l | tr -d ' ') persoon/personen veranderden na de back-up hun voorkeur voor de"
  echo "kennisgeving per e-mail (adres, aan of uit). Nu staat weer de voorkeur uit de back-up. ${opnieuw:-?} van hen"
  echo "kregen een bericht in het portaal; de kennisgever mailt hen niet tot ze de voorkeur opnieuw instellen."
  if [ "${zonder_persoon:-0}" != 0 ]; then
    echo "$zonder_persoon persoon/personen ontstonden pas na de back-up en bestaan nu niet meer; geen bericht."
  fi
  echo "Persoons-ID's:"
  echo "$voorkeuren" | sed 's/^/  - /'
fi
