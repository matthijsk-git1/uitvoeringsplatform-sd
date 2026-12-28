#!/bin/bash
# Vernietigt in het lokale cluster de zaken van één gemeente die aan de beurt zijn (R-036; ADR-0041, optie 6A): het
# beheercommando van de API (apps/api/src/vernietiger/main.ts) in een kortlevende pod, door een mens gestart. Er is
# geen CronJob en geen Deployment: het systeem vernietigt nooit uit zichzelf.
#
# Zonder --voer-uit is het een proef: het commando toont wat het zou doen en verandert niets. Met --voer-uit
# vernietigt het elke afgeronde zaak die op dat moment, op de echte klok, op de vernietigingslijst staat, een akkoord
# van de teamleider heeft dat niet vervallen is: eerst de database (per zaak een transactie, met de verklaring van
# vernietiging en een auditregel), dan de inhoud van de documenten in de objectopslag, met alle versies. Vernietigen
# is niet terug te draaien; een herstel uit een oudere back-up vernietigt opnieuw (herstel.sh). Vóór en na een echte run
# schrijft het commando het vernietigingsregister in de objectopslag, zodat dat ook geldt als de hele database weg is
# (ADR-0041, aanvulling 2026-12-24). Is het register vooraf niet te schrijven, dan wordt er niets vernietigd.
#
# Zo gaat het:
#   - het image van deploy/api, op digest, met de securityContext van de Job migratie (gedeeld.sh);
#   - de pod krijgt alleen het wachtwoord van de rol vernietiger_<gemeente> van deze gemeente, en alleen met
#     --voer-uit de sleutel beheer van de objectopslag; niet de beheerrol van postgres;
#   - het netwerkbeleid laat de pod alleen bij postgres en de objectopslag (infra/k8s/base/basis/netwerkbeleid.yaml);
#   - de uitvoer noemt nummers van zaken, redenen en aantallen, nooit iets uit een zaak.
# Blijft er een object staan of breekt de run af, dan eindigt het script met een fout; start het later opnieuw. Een
# zaak die bezet was, staat in de uitvoer en gaat mee met een volgende run.
# Gebruik:
#   bash scripts/cluster/vernietig.sh <gemeente> [--voer-uit] [--zaak=<nummer> ...]
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/cluster/gedeeld.sh

GEBRUIK="gebruik: vernietig.sh <gemeente> [--voer-uit] [--zaak=<nummer> ...]"
gemeente="${1:-}"
[ -n "$gemeente" ] || fout "$GEBRUIK"
shift
voer_uit=nee
argumenten=("dist/vernietiger/main.js" "$gemeente")
for argument in "$@"; do
  case "$argument" in
    --voer-uit)
      [ "$voer_uit" = nee ] || fout "$GEBRUIK"
      voer_uit=ja
      ;;
    --zaak=?*)
      # Alleen de tekens van een intern ID: het nummer komt in de argumenten van de pod.
      [[ "${argument#--zaak=}" =~ ^[A-Za-z0-9._-]+$ ]] || fout "ongeldig nummer van een zaak: ${argument#--zaak=}"
      ;;
    *) fout "$GEBRUIK" ;;
  esac
  argumenten+=("$argument")
done
controleer_context
controleer_gemeente "$gemeente"
image=$(api_image)

achtervoegsel=$(od -An -N6 -tx1 /dev/urandom | tr -d ' \n')
pod="vernietig-$gemeente-$achtervoegsel"
pod="${pod//_/-}"
# De argumenten als JSON-lijst, een per regel gelezen: jq leest een argument dat met -- begint anders als eigen optie.
argumenten_json=$(printf '%s\n' "${argumenten[@]}" | jq -Rnc '[inputs]')
overrides=$(vernietigpod_overrides "$pod" "$image" "$argumenten_json" "$gemeente" "$voer_uit")
status=0
uitvoer=$(k -n "$NS" run "$pod" -i --rm --quiet --restart=Never --image="$image" \
  --override-type=strategic --overrides="$overrides" </dev/null 2>&1) || status=$?
# Het commando logt per regel "<gemeente>: <tekst>", met alleen nummers van zaken, redenen en aantallen (ADR-0003).
echo "$uitvoer"
if echo "$uitvoer" | grep -q "^$gemeente: het vernietigingsregister is niet te schrijven; er is niets vernietigd"; then
  fout "vernietigen in gemeente_$gemeente: niet begonnen, want het vernietigingsregister is niet te schrijven"
fi
echo "$uitvoer" | grep -q "^$gemeente: klaar: " ||
  fout "vernietigen in gemeente_$gemeente: geen bevestiging van het commando; kijk in de audit wat er gebeurd is"
if [ "$voer_uit" = ja ]; then
  echo "$uitvoer" | grep -q "^$gemeente: objecten: verwijderd " ||
    fout "vernietigen in gemeente_$gemeente: de objectopslag is niet opgeruimd; start het commando opnieuw"
  echo "$uitvoer" | grep -q "^$gemeente: register: bijgewerkt, " ||
    fout "vernietigen in gemeente_$gemeente: het vernietigingsregister is niet bijgewerkt; start het commando opnieuw"
fi
[ "$status" = 0 ] ||
  fout "vernietigen in gemeente_$gemeente is niet helemaal gelukt (een object bleef staan of de run brak af); start het commando later opnieuw"
if [ "$voer_uit" = ja ]; then
  echo "ok: vernietigd in gemeente_$gemeente; de verklaringen van vernietiging staan in de database en in het register"
else
  echo "ok: proef in gemeente_$gemeente; er is niets vernietigd. Met --voer-uit wel."
fi
