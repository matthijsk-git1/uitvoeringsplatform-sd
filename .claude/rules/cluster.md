---
paths:
  - "scripts/cluster/**"
  - "infra/flux/**"
  - "infra/images/**"
  - "infra/k8s/**"
  - "infra/kind/**"
---

# Lokaal cluster

Uitsluitend naar de context `kind-uitvoeringsplatform`. De CI-job `cluster` staat in `.claude/rules/ci-scripts.md`.

- `pnpm cluster:op`: lokaal kind-cluster van niets tot werkend platform (ADR-0021, ADR-0022,
  ADR-0023): registry, images bouwen, SBOM en scan, CA en certificaten, wegwerpsecrets, Flux
  vanaf een OCI-artefact van `infra/` in twee delen (eerst het fundament met Keycloak), keyless
  ondertekenen met een eigen Fulcio en TSA en de bouwidentiteit uit de realm `bouw` (niets naar
  buiten), dan de apps, en een rooktest die via de werkplek inlogt als `fatima` en via het portaal
  als `kees` (ADR-0026), en als `kees` met een eigen adres meldt tot de kennisgeving in Mailpit staat
  (ADR-0031), en toetst dat de ketenverzender een verse hartslag heeft en dat de laatste rondes slaagden (ADR-0038); meldt de tijd tegen de doeltijd van 15 minuten. De handtekening van SeaweedFS (publieke
  Sigstore) controleert de job `images-van-anderen` van `ci.yml`; `cluster:op` alleen met `CONTROLEER_SEAWEEDFS=ja`
  (ADR-0023, aanvulling 2026-11-13). Daarna
  `https://localhost:5173` (werkplek) en `https://localhost:5174` (portaal); wachtwoorden van de
  testgebruikers alleen in de terminal. Vereist Docker, kind v0.33.0, flux v2.9.6, cosign v3.1.3,
  kubectl, jq, openssl, curl en de poorten 3004, 5001, 5173, 5174, 5555 en 8443 (dus niet
  tegelijk met `pnpm lokaal` of `pnpm controle:omgeving`).
  Uitsluitend naar de context `kind-uitvoeringsplatform`. Zie `infra/k8s/README.md`
- `pnpm cluster:af`: gooit cluster, registry, Fulcio, TSA en de map met sleutels en certificaten weg; back-ups in
  `$STAAT/back-ups` blijven staan, ook bij een nieuwe `cluster:op` (`wis_staat`; `test-cluster-af.sh`)
- `pnpm cluster:back-up <gemeente> [bestand]` en `pnpm cluster:herstel <gemeente> <bestand>`:
  `pg_dump` met `--inserts` van één gemeentedatabase in het cluster, als beheerrol; beide schrijven
  een auditregel. De stand van de back-up (de laatste migratie) staat in de uitvoer en in de auditregel.
  Herstel via herstel-cli in een kortlevende pod met het image van de API, als beheerrol, in één transactie:
  eerst de gegevens uit de back-up terugzetten, dan de migraties die de back-up nog niet had, en de audittrail
  groeit alleen (regels van na de back-up blijven; afwijkende regels worden gemeld, en ook wie na de back-up de
  voorkeur voor de kennisgeving veranderde, met alleen het persoons-ID en een auditregel per getoonde persoon, KG9). Een back-up met `COPY` (van
  vóór `--inserts`) wordt geweigerd; maak dan eerst een nieuwe. "database bezet" (`55P03`): niets veranderd,
  later opnieuw. De reeksen van het toewijzingsnummer en de berichtidentificatie gaan bij een herstel nooit terug (een
  nummer dat de aanbieder al kreeg, komt niet opnieuw; `herstel.sh` meldt het, ADR-0038). Vernietigd blijft vernietigd: de oordelen, de verklaringen van vernietiging en de lijst van objecten die nog weg moeten blijven zoals vóór het herstel, en een zaak met een verklaring die de back-up terugbrengt gaat in dezelfde transactie opnieuw weg, met een auditregel `opnieuw vernietigen na herstel` (R-036, ADR-0041 optie 5A; `test-herstel-schema.sh`, geval 7). Voor een dossier bijzondere bijstand geldt hetzelfde (geval 7b). Niemand krijgt meer toegang dan vlak vóór het herstel (AUD-005; ADR-0021, aanvulling 2026-12-23; `test-herstel-toegang.sh`): blokkades van
  ouders en overgedragen zaken van na de back-up komen terug, ook naar een ander team (een team van na de back-up komt terug zonder leden), beëindigde lidmaatschappen eindigen opnieuw, en de uitvoer noemt wie de
  beheerder opnieuw toevoegt. Het herstel weigert als een blokkade niet terug kan (`--blokkade-vervalt=<aanvraag>` bevestigt dat) en als
  de database de back-up niet kent, dus ook bij een leeg cluster (`--toegang-uit-back-up`). In dat laatste geval leest het ook het vernietigingsregister uit de
  objectopslag, en weigert het als dat ontbreekt of onvolledig is (`--zonder-volledig-register`; AUD-038, ADR-0041 aanvulling
  2026-12-24, `test-herstel-register.sh`). Wat te doen na verlies: `docs/draaiboeken/herstel-na-verlies.md`. Een kapotte back-up of een back-up van een andere gemeente (ook zonder grants) verandert niets. De map voor de back-up moet van jou zijn en hoogstens 700; een ruimere map wordt
  geweigerd (dreigingsmodel `verslag.md` I7, VS3). `pnpm cluster:oefen-herstel [gemeente]` oefent dat met een merkteken en
  controleert ook de audit en dat de andere gemeenten ongemoeid blijven, dat een Jeugdzaak en een zaak van Inkomen met een rij in elke tabel onder
  `jeugdaanvraag` en `inkomensaanvraag` terug zijn (een tabel die ze mist, laat de oefening falen; `herstelzaken.sh`), en dat een document met een echt
  object na het herstel terug en op te halen is (herstel zet alleen de database terug, ADR-0030). Met `OEFEN_AUDITREGELS=<aantal>`
  ook met zoveel extra auditregels, die daarna blijven staan; de job `cluster` doet dat met een half miljoen (AUD-006)
- `pnpm cluster:oefen-uitval`: sluit de database van vlietdorp af, zet haar schema een migratie terug en sluit daarna elke database
  af, en meet langs nginx, BFF en Service dat heuvelstad blijft werken en de API alleen bij het laatste uit dienst gaat (ADR-0014,
  aanvulling 2026-12-23). Zet alles terug, ook als een controle faalt. Zet nieuwe wachtwoorden voor fatima en iris
- `pnpm cluster:vernietig <gemeente> [--voer-uit] [--zaak=<nummer> ...]`: het beheercommando dat vernietigt in het
  cluster (R-036, ADR-0041 optie 6A; `scripts/cluster/vernietig.sh`): een kortlevende pod met het image van de API op
  digest, met alleen het wachtwoord van `vernietiger_<gemeente>` van die gemeente en, alleen met `--voer-uit`, de
  sleutel beheer van de objectopslag; het netwerkbeleid laat hem alleen bij postgres en de objectopslag. Zonder
  `--voer-uit` een proef. Geen CronJob: een mens start het. Niet terug te draaien; uitsluitend naar de context
  `kind-uitvoeringsplatform`. `pnpm cluster:oefen-herstel` vernietigt zo een zaak die de oefening zelf maakt en toetst
  dat het herstel haar niet terugbrengt
- `pnpm cluster:specificaties`: na `cluster:op` de specificaties via de browser tegen de werkplek en
  het portaal in het cluster (achter nginx, https; een inwoner via het portaal; zonder de scenario's in
  `ALLEEN_VIA_DE_API`; met `SCENARIOS=cluster` alleen de selectie `IN_HET_CLUSTER`, zoals de CI-job `cluster` op een
  PR die `infra/` en `scripts/cluster/` niet raakt (herstel en oefeningen tellen niet mee) en op main; alles met het
  label `cluster`, wekelijks en handmatig, ADR-0021, aanvullingen 2026-12-12 en 2026-12-25), en axe tegen de werkplek
  (alleen laptop; de omgevingstest doet ook 320 pixels) en tegen het portaal (telefoon en laptop), en
  `terug-na-uitloggen` achter het echte nginx (VS8), en `vol-verslag`: Fatima slaat zeven onderwerpen van 10.000
  tekens op en de grootste body die Zod doorlaat komt door nginx tot de API (dreigingsmodel `verslag.md` D2, #258).
  Testgegevens via `kubectl port-forward` naar postgres; zet daarna verse wachtwoorden voor de
  testgebruikers (op het scherm). Vereist `pnpm install` en `127.0.0.1 keycloak.localhost` in
  `/etc/hosts`; een minuut tussen twee runs (inloglimiet van de BFF, M4)
- `bash scripts/cluster/controleer-afscherming.sh`: in een draaiend cluster: postgres weigert
  verbindingen zonder TLS, de objectopslag spreekt https en weigert zonder sleutel en alleen de API komt
  erbij, op 8443 (ADR-0030), de NetworkPolicies laten alleen de bedoelde verbindingen door (elke app
  alleen naar de eigen BFF, en alleen die app bij die BFF; alleen de kennisgever bij Mailpit, en de
  kennisgever alleen naar postgres en Mailpit; de ketenverzender alleen naar postgres, ADR-0038; de pod die vernietigt alleen naar postgres en de objectopslag, met alleen de eigen geheimen, ADR-0041), Mailpit spreekt SMTP alleen met TLS (ADR-0031), Pod
  Security weigert een pod met `--privileged`, de images zijn ondertekend door de bouwidentiteit,
  `cosign verify` weigert een andere identiteit of uitgever, en de policy-controller laat alleen
  eigen images met een attestatie van de bouwidentiteit en Keycloak, postgres, de objectopslag en Mailpit
  op hun digest toe (ADR-0023; negen gevallen met `kubectl run --dry-run=server`)
- `bash scripts/cluster/maak-policy-controller.sh`: maakt `infra/k8s/base/beleid/policy-controller.yaml`
  opnieuw uit de Helm-chart van de Sigstore policy-controller (chart op checksum, helm in een
  container); bij een nieuwe versie checksums ophogen, draaien en de diff nakijken. Dependabot
  kent dit bestand niet (ADR-0023). Vereist Docker, curl en node
- `bash scripts/cluster/controleer-inloglimiet.sh`: in een draaiend cluster: de inloglimiet van de BFF
  van werkplek en portaal telt achter nginx het adres dat nginx doorgeeft, niet een vervalste
  `X-Forwarded-For` (dreigingsmodel D1, LES-0008); gebruikt de inloglimiet van die minuut op
