#!/bin/bash
# Alle controles die ook in de pipeline draaien (ADR-0008: logica in de repo, niet in Actions).
# In GitHub Actions komt bovenaan de samenvatting van de job een overzicht: per stap wat hij
# bewaakt, de uitkomst en de duur. De tabellen van Vitest staan eronder, per pakket.
set -euo pipefail
cd "$(dirname "$0")/../.."

. scripts/ci/samenvatting.sh
huidige=""
uitleg=""
begin=0

afsluiten() { # uitkomst van de lopende stap
  [ -n "$huidige" ] && samenvatting_regel "$1" "$huidige" "$uitleg" "$(samenvatting_duur $((SECONDS - begin)))"
  huidige=""
}
stap() { # naam, wat de stap bewaakt
  afsluiten "✅"
  huidige="$1"
  uitleg="$2"
  begin=$SECONDS
  echo; echo "== $1"
}
overzicht() {
  local status=$?
  if [ "$status" -ne 0 ]; then afsluiten "❌"; else afsluiten "✅"; fi
  if [ "$status" -ne 0 ]; then
    toelichting="De stap met ❌ faalde; de stappen erna zijn niet uitgevoerd. Zie de log van de stap Controles."
  else
    toelichting="Elke regel is één stap uit \`scripts/ci/alles.sh\`."
  fi
  samenvatting_schrijven "pnpm controle" "$status" "$toelichting" "" "Stap" "Wat hij bewaakt" "Duur"
}
trap overzicht EXIT

stap "Opmaak (ADR-0019)" "Code en configuratie zijn opgemaakt met Prettier"
pnpm format:controle

stap "Bescherming van instellingen en hooks" "De hook blokkeert schrijven in de alleen-lezen paden"
bash scripts/ci/test-hook.sh

if [ -f pnpm-lock.yaml ]; then
  stap "Lockfile past bij packageManager" "De lockfile is gemaakt met de vastgezette pnpm (LES-0002)"
  bash scripts/ci/lockfile-pnpm-versie.sh
fi

stap "Lintregel domeinlaag" "De lintregel weigert frameworks in \`*/domain/\`"
node scripts/ci/test-lintregel.mjs

stap "Realm-exports (dreigingsmodel M1 en M2)" "Realms zonder testclient of wachtwoordgrant, met brute-forcebescherming"
node scripts/ci/controleer-realms.mjs

stap "Images in infra/k8s gelijk aan compose (ADR-0021)" "Cluster en compose draaien dezelfde postgres en Keycloak"
node scripts/ci/controleer-k8s-images.mjs

stap "Dependabot werkt compose en infra/k8s samen bij (LES-0013)" "Eén pull request van Dependabot hoogt een image van anderen op elke plek op"
node scripts/ci/controleer-dependabot-images.mjs

stap "Uitzonderingen voor de images van anderen (ADR-0022)" "Elke uitzondering op de scan heeft een reden en een einddatum, en is niet verlopen; een nieuwe Trivy is nagekeken"
node scripts/ci/controleer-uitzonderingen-images.mjs

stap "Images van anderen uit infra/k8s/base/basis (ADR-0022)" "De scan vindt de images, elk op tag plus digest"
node scripts/ci/images-van-anderen.mjs lijst

stap "Pods in infra/k8s zonder service links (LES-0004)" "Elke pod heeft \`enableServiceLinks: false\`"
node scripts/ci/controleer-k8s-pods.mjs

stap "curl met --retry heeft --max-time (LES-0005)" "Geen retry zonder tijdsgrens per poging in de scripts"
node scripts/ci/controleer-curl.mjs

stap "Contextcontrole van de clusterscripts (LES-0007)" "Clusterscripts gaan alleen naar het lokale kind-cluster"
bash scripts/ci/test-contextcontrole.sh

stap "Map voor een back-up (dreigingsmodel verslag, VS3)" "back-up.sh weigert een map die niet van jou is of ruimer dan 700"
bash scripts/ci/test-back-upmap.sh

stap "Cluster weggooien wist geen back-ups (AUD-008)" "cluster:af en cluster:op wissen de sleutels, en laten de back-ups staan"
bash scripts/ci/test-cluster-af.sh

stap "NetworkPolicy-controles van het cluster (LES-0007)" "Open waar dicht moet, of een mislukte exec, laat de controle falen; tegelijk per pod, in vaste volgorde"
bash scripts/ci/test-netwerkcontroles.sh

stap "Overdracht van back-up en herstel (LES-0029)" "Kapt kubectl een overdracht af, dan volgt een nieuwe poging of een fout; nooit een halve back-up"
bash scripts/ci/test-overdracht.sh

stap "Sonde van de herstelpod (ADR-0021)" "De sonde wacht begrensd op het netwerkbeleid van een verse pod, en meldt een doel dat open blijft"
node scripts/ci/test-herstel-sonde.mjs

stap "Volgorde van cluster:op (ADR-0021)" "Bouwen tegelijk met het cluster; een bouwfout laat op.sh falen; pushen pas na het bouwen; geen weesproces"
bash scripts/ci/test-cluster-op.sh

stap "Handtekening van SeaweedFS (ADR-0023)" "Een andere identiteit, tag of uitgever, of een storing, laat de controle falen"
bash scripts/ci/test-images-van-anderen-handtekening.sh

stap "Wanneer de job cluster draait (ADR-0021)" "Elk pad dat het cluster raakt, en elke twijfel, zet de job cluster aan"
bash scripts/ci/test-cluster-nodig.sh

stap "Wanneer omgeving en images overslaan (ADR-0021)" "Alleen een pull request met niets dan documentatie slaat de zware jobs over; elke twijfel draait ze"
bash scripts/ci/test-zware-jobs-nodig.sh

stap "De job wijzigingen (ADR-0021)" "Bij twijfel draait elke job; ci.yml en wijzigingen.sh noemen dezelfde jobs, dezelfde if en dezelfde cron"
bash scripts/ci/test-wijzigingen.sh

stap "Formaten van axe op de werkplek (ADR-0021)" "Altijd 320 pixels en laptop; alleen het cluster mag de smalle breedte overslaan"
node scripts/ci/test-axe-formaten.mjs

stap "Wat main mag overslaan (ADR-0021)" "Alleen een job die op de pull request al groen was op precies dezelfde inhoud, hoogstens 24 uur geleden"
bash scripts/ci/test-al-groen.sh

stap "De poort van een pull request (ADR-0021)" "De zware jobs slaan alleen over als de pull request een draft is of achterloopt op main; bij twijfel draaien ze"
bash scripts/ci/test-poort.sh

stap "Meetscript voor het verbruik van Actions" "De afronding per job, de prijs per runner, en geen half rapport bij gegevens die niet compleet zijn"
node scripts/ci/test-actions-verbruik.mjs

stap "Status van de ADR's (#99)" "De tabel in \`docs/adr/README.md\` noemt dezelfde status als elk ADR-bestand"
node scripts/ci/controleer-adr-status.mjs

stap "XSD's van iWmo op checksum (ADR-0039)" "Een andere zip, een pagina zonder download of een zip zonder de XSD laat het script falen, en laat niets achter"
bash scripts/ci/test-iwmo-xsd.sh
bash scripts/ci/test-ijw-xsd.sh

stap "Feestdagentabel op tijd aangevuld (#505)" "De tabel dekt nog minstens acht weken, en er is geen jaar uit gehaald"
node scripts/ci/controleer-feestdagentabel.mjs

stap "Dekking van de scenario's" "Elk scenario uit de specificaties is uitgevoerd of uitgesteld met reden"
node tests/controleer-scenarios.ts

stap "De controles hierboven zelf getest (LES-0003)" "Elke controle faalt op een opstelling met precies één fout"
bash scripts/ci/test-controles.sh

stap "Lint" "ESLint over alle pakketten"
pnpm lint

stap "Typecheck" "TypeScript strict over alle pakketten"
pnpm typecheck

stap "XSD's van iWmo ophalen (ADR-0039)" "De XSD's van iWmo 3.2 staan niet in de repository; de zip komt van istandaarden.nl en past op de checksum van B-056"
bash scripts/ci/iwmo-xsd.sh
bash scripts/ci/ijw-xsd.sh

# Per pakket, zodat elke tabel van Vitest in de samenvatting een kop heeft.
pakketten=$(pnpm m ls --json --depth -1 | node -e '
  for (const p of JSON.parse(require("fs").readFileSync(0, "utf8")))
    if (p.path !== process.cwd() && require(p.path + "/package.json").scripts?.test) console.log(p.name)')
for pakket in $pakketten; do
  stap "Unittests ${pakket#@uitvoeringsplatform/}" "Vitest in $pakket, zonder database"
  samenvatting_kop "Unittests $pakket"
  pnpm --filter "$pakket" test
done

stap "Build" "Alle pakketten bouwen"
pnpm build

# Na de build: de toets gebruikt herstel-cli uit apps/api/dist.
stap "Herstel vergrendelt de audit (ADR-0021)" "Een auditregel die de app tijdens een herstel schrijft, wacht en gaat niet verloren; herstel-cli op een wegwerp-postgres"
bash scripts/ci/test-herstel-audit.sh

stap "Herstel brengt een hele zaak terug (ADR-0021, LES-0010)" "Een zaak van de Wmo, van Jeugd en van Inkomen met een rij in elke tabel; een tabel die de proef niet raakt en niet met reden is uitgezonderd, laat de controle falen"
bash scripts/ci/test-herstel-zaken.sh

stap "Herstel geeft niemand meer toegang dan vlak ervoor (AUD-005, ADR-0021)" "Een blokkade, een beëindigd lidmaatschap en een overgedragen zaak van na de back-up blijven gelden; gevraagd aan de use cases van de API"
bash scripts/ci/test-herstel-toegang.sh

stap "Vernietigd blijft vernietigd, ook na het verlies van de database (AUD-038, ADR-0041)" "Een weggegooide database, een oudere back-up en het vernietigingsregister; zonder volledig register weigert het herstel"
bash scripts/ci/test-herstel-register.sh

stap "Een nieuwe gemeente inrichten uit een bestand (AUD-050, ADR-0051)" "Een verzonnen derde gemeente krijgt haar hele inrichting; een tabel of kolom die het bestand niet kent, laat de controle falen"
bash scripts/ci/test-inrichten.sh

stap "Een databaserol toevoegen aan een gevulde gemeente (AUD-105, ADR-0050)" "Maakt wat ontbreekt en laat de rest staan, ook wachtwoorden en gegevens; een tweede keer verandert niets"
bash scripts/ci/test-rollen.sh

stap "Herstel past in het geheugen van de herstelpod (AUD-006, ADR-0021)" "Een half miljoen auditregels binnen de limiet van de pod; afgebroken, mislukt of gestopt halverwege verandert niets"
bash scripts/ci/test-herstel-geheugen.sh

if [ -f pnpm-lock.yaml ]; then
  stap "Kwetsbaarheden in dependencies (hoog en kritiek)" "\`pnpm audit\` op HIGH en CRITICAL"
  pnpm audit --audit-level high
fi

echo; echo "Alle controles groen."
