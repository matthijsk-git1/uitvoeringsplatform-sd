# infra/k8s

Het platform in Kubernetes, met Kustomize (ADR-0021). Alleen synthetische data.

- `base/basis/`: het fundament: de namespace `uitvoeringsplatform` (Pod Security `restricted`),
  de NetworkPolicies, postgres, Keycloak, de objectopslag (SeaweedFS, ADR-0030) en Mailpit (ADR-0031).
  Geen eigen images.
- `base/platform/`: de migratie, API, BFF en werkplek, en de BFF (`bff-portaal`, `BFF_APP=portaal`)
  en het portaal van de inwoner (ADR-0026), de kennisgever (ADR-0031, met het image van de API) en de
  ketenverzender (ADR-0038, ook met het image van de API; alleen naar postgres, de keten is nagebootst).
  Ook het betaalproces van Inkomen en het nagebootste financiële systeem, met hetzelfde image (ADR-0049).
- `base/beleid/`: de Sigstore policy-controller in `cosign-system` (ADR-0023). Gemaakt door
  `scripts/cluster/maak-policy-controller.sh`; aanpassingen als patch in de kustomization.
- `overlays/lokaal/beleid-regels/`: wat de controller in `uitvoeringsplatform` toelaat
  (`TrustRoot` en ClusterImagePolicies).
- `overlays/lokaal/basis/` en `overlays/lokaal/platform/`: het lokale kind-cluster
  (`infra/kind/`). De werkplek op `https://localhost:5173`, het portaal op `https://localhost:5174`
  en Keycloak op `https://keycloak.localhost:8443`, via NodePort.

Opbouwen en weggooien: `pnpm cluster:op` en `pnpm cluster:af` (`scripts/cluster/`). Flux
synchroniseert vanaf een OCI-artefact van `infra/` in de lokale registry (`infra/flux/`), in
delen (ADR-0023). Het script bouwt en scant de images op de achtergrond, terwijl het cluster en
deel 1 opkomen (ADR-0021, aanvulling 2026-11-13); de log staat in `$STAAT/bouwen.log` en komt na
het fundament in één blok op het scherm, voor het pushen.

1. `beleid` en `beleid-regels`, dan `basis` (`lokaal-basis.yaml`): de policy-controller, zijn
   regels en het fundament.
2. Het script maakt in Keycloak de bouwidentiteit (realm `bouw`), en ondertekent de eigen images
   keyless met een eigen Fulcio en TSA (`infra/kind/sigstore/`). `cosign verify` controleert
   handtekening en SBOM-attestatie op die identiteit.
3. Pas dan `uitvoeringsplatform` (`lokaal-platform.yaml`): de apps, met de gecontroleerde digests.
   Hangt af van `basis`.

## TLS

Aan de rand (werkplek, portaal en Keycloak), naar postgres, naar de objectopslag en naar Mailpit;
binnen het cluster verder niet (ADR-0021, M5 deels). Het script maakt per cluster een eigen CA (30
dagen geldig). API, BFF, migratie en kennisgever vertrouwen die via `NODE_EXTRA_CA_CERTS` (ConfigMap
`platform-ca`); naar postgres met `PGSSLMODE=verify-full`, naar de objectopslag over https op 8443
(`OBJECTOPSLAG_URL`). De kennisgever spreekt SMTP met Mailpit met TLS vanaf de verbinding
(`SMTP_TLS=ja`, poort 1025); Mailpit weigert SMTP zonder TLS (`--smtp-require-tls`, ADR-0031).

## Geheimen en certificaten

Staan nooit in git. Het script maakt ze per cluster aan, met wegwerpwaarden:

| Naam                                                          | Soort        | Sleutels                                         | Wie                                   |
| ------------------------------------------------------------- | ------------ | ------------------------------------------------ | ------------------------------------- |
| `postgres-beheer`                                             | Secret       | `POSTGRES_ADMIN_USER`, `POSTGRES_ADMIN_PASSWORD` | postgres, migratie                    |
| `database-gemeenten`                                          | Secret       | `APP_<GEMEENTE>_PASSWORD`                        | postgres (init), migratie, API        |
| `database-kennisgever`                                        | Secret       | `KENNISGEVER_<GEMEENTE>_PASSWORD`                | postgres (init), kennisgever          |
| `database-teambeheer` | Secret | `TEAMBEHEER_<GEMEENTE>_PASSWORD` | postgres (init), API (alleen de beheerroutes, ADR-0035) |
| `database-ketenverzender` | Secret | `KETENVERZENDER_<GEMEENTE>_PASSWORD` | postgres (init), ketenverzender (ADR-0038) |
| `kindsleutel` | Secret | `KINDSLEUTEL_GEHEIM` | API (ADR-0043) |
| `database-vernietiger` | Secret | `VERNIETIGER_<GEMEENTE>_PASSWORD` | postgres (init); de pod van `vernietig.sh`, alleen de sleutel van de ene gemeente (ADR-0041) |
| `database-inkomen` | Secret | `INKOMEN_<GEMEENTE>_PASSWORD` | postgres (init), API (alleen de module Inkomen, ADR-0050) |
| `database-betaler` | Secret | `BETALER_<GEMEENTE>_PASSWORD` | postgres (init), betaalproces (ADR-0050) |
| `financieel-nagebootst` | Secret | `FINANCIEEL_NAGEBOOTST_PASSWORD` | het nagebootste financiële systeem en de Job `financieel-inrichten`, die zijn database maakt (ADR-0049) |
| `keycloak-beheer`                                             | Secret       | `KEYCLOAK_ADMIN_USER`, `KEYCLOAK_ADMIN_PASSWORD` | Keycloak                              |
| `werkplek-client`                                             | Secret       | `WERKPLEK_CLIENT_SECRET_<GEMEENTE>`              | BFF                                   |
| `portaal-client`                                              | Secret       | `PORTAAL_CLIENT_SECRET_<GEMEENTE>`               | BFF van het portaal                   |
| `objectopslag-beheer`                                         | Secret       | `OBJECTOPSLAG_BEHEER_PASSWORD`                   | objectopslag, migratie; de pod van `vernietig.sh` bij een echte run |
| `objectopslag-register` | Secret | `OBJECTOPSLAG_REGISTER_PASSWORD` | objectopslag; de pod van `herstel.sh`, die alleen het vernietigingsregister leest (ADR-0041) |
| `objectopslag-gemeenten`                                      | Secret       | `OBJECTOPSLAG_APP_<GEMEENTE>_PASSWORD` en `OBJECTOPSLAG_INKOMEN_<GEMEENTE>_PASSWORD` (ADR-0050) | objectopslag, API                     |
| `werkplek-tls`, `portaal-tls`, `keycloak-tls`, `postgres-tls` | Secret (TLS) | `tls.crt`, `tls.key`                             | werkplek, portaal, Keycloak, postgres |
| `objectopslag-tls`, `mailpit-tls`                             | Secret (TLS) | `tls.crt`, `tls.key`                             | objectopslag, Mailpit                 |
| `platform-ca`                                                 | ConfigMap    | `ca.crt`                                         | API, BFF, migratie, kennisgever       |

De sleutels, certificaten en SBOM's staan daarnaast in de map die het script noemt (standaard
`$TMPDIR/uitvoeringsplatform-cluster`); `pnpm cluster:af` gooit die weg, behalve de back-ups in `back-ups/`. In `sigstore/` daarvan:

- de CA van Fulcio, met een versleutelde sleutel;
- de sleutel en de keten van de TSA (de sleutel van de root gooit het script meteen weg);
- het client-secret van de bouwidentiteit;
- `trusted_root.json` en `signing-config.json` voor cosign.

## Ondertekenen (ADR-0023)

Fulcio en de TSA draaien naast het cluster, alleen op 127.0.0.1 (poorten 5555 en 3004), over
http: cosign op macOS vertrouwt geen eigen CA. Fulcio accepteert alleen tokens van
`https://keycloak.localhost:8443/realms/bouw` (client `sigstore`, audience `sigstore`) en haalt de
sleutels van Keycloak via https. Een doorgeefcontainer zet die poort binnen Fulcio door naar de
NodePort van Keycloak, zodat het op de Mac en op de Linux-runner hetzelfde werkt. Er is geen
Rekor en geen CT-log: niets gaat naar buiten. Na het ondertekenen zijn Fulcio en de TSA niet meer
nodig voor de controle.

## Wat het cluster toelaat (ADR-0023)

In de namespace `uitvoeringsplatform` start een pod alleen als elk image een ClusterImagePolicy
doorstaat:

- **Eigen images** (`localhost:5001/uitvoeringsplatform/*`): een CycloneDX-attestatie van de
  bouwidentiteit, keyless, met een tijdstempel van onze TSA. De policy-controller controleert in
  het nieuwe formaat alleen attestaties, geen gewone handtekeningen.
- **Keycloak, postgres, de objectopslag en Mailpit**: alleen op de digest uit de manifests. De handtekening van
  de release-workflow van SeaweedFS (publieke Sigstore) controleert de workflow `images-van-anderen` op
  de pull request die het image wijzigt; `cluster:op` vertrouwt de digest. Met `CONTROLEER_SEAWEEDFS=ja`
  doet `cluster:op` de controle toch, vóór de uitrol (ADR-0023, aanvulling 2026-11-13).
- **Al het andere** wordt geweigerd, ook als de controller niet draait (`failurePolicy: Fail`).

`cluster:op` zet de CA van Fulcio, de keten van de TSA en de digests in de ConfigMap
`beleid-waarden` (`flux-system`); Flux vult ze in. Een doorgeefcontainer in de pod van de
controller maakt `localhost:5001` daar bereikbaar.

Zelf controleren, na `pnpm cluster:op`:

```
. scripts/cluster/gedeeld.sh
cosign_controleer verify localhost:5001/uitvoeringsplatform/api@<digest>
```

## Back-up en herstel

Per gemeente, met `pg_dump` in het eigen formaat en `pg_restore` (`scripts/cluster/`):

```
pnpm cluster:back-up vlietdorp            # pad op stdout, standaard in de map van het script
pnpm cluster:herstel vlietdorp <bestand>  # één transactie; gegevens uit de back-up, audit groeit alleen
pnpm cluster:oefen-herstel vlietdorp      # merkteken, back-up, verlies, kapotte en echte back-up, controle
```

- Herstel zet de gegevens terug naar de stand van de back-up, maar de audittrail groeit alleen:
  auditregels van na de back-up blijven staan, en het herstel krijgt zelf een regel. Wijkt een
  auditregel af van de back-up, dan staat de versie uit de back-up er weer en meldt het script
  hoeveel regels dat zijn (ADR-0021).
- Een kapotte back-up, of een back-up met `COPY` (van vóór `--inserts`), faalt zonder iets te veranderen. Een
  back-up uit een ouder schema zet het herstel terug, en daarna draait het de migraties die de back-up nog niet
  had (ADR-0021, aanvulling 2026-11-14; LES-0014).
- Het herstel zelf draait herstel-cli in een kortlevende pod (`kubectl run --rm`) met het image van de API op
  digest, als beheerrol, met de securityContext en de secrets van de Job `migratie` (zonder de beheersleutel van de
  objectopslag). Het leest de back-up als stroom, dus de geheugenlimiet van de pod hangt niet aan het aantal rijen. Komt er 60
  seconden niets binnen, dan stopt het en verandert er niets (ADR-0021, aanvulling 2026-12-23).
- De rollen en de database zelf staan niet in de back-up (init-script), de grants wel.
- Een back-up van een andere gemeente weigert het herstel, en er verandert niets: op een grant aan een rol van een
  andere gemeente, en zonder grants (`--no-acl`) op een auditregel van een andere gemeente (ADR-0021, aanvulling
  2026-12-04).
- Bij een overdracht wacht het commando in de postgres-pod tot alles hier binnen is; anders kan het einde verloren gaan. Kapt
  `kubectl` de overdracht toch af, dan proberen `back-up.sh` en `herstel.sh` het opnieuw, hoogstens drie keer. De back-up
  heeft dezelfde SHA-256 als in de postgres-pod, anders is er geen back-up en een fout (LES-0029).
- Een back-up is alleen voor de eigenaar: het bestand 600, de map 700. Een map die niet van jou is of
  ruimer dan 700, weigert `back-up.sh` vóór er iets geschreven is. Nog niet versleuteld (dreigingsmodel
  `verslag.md`, VS3).
- `pnpm cluster:af` en `pnpm cluster:op` laten de back-ups staan en noemen de map; weggooien doe je zelf. De standaardmap
  staat in de tijdelijke map van je computer, en die ruimt het besturingssysteem op: geef een eigen pad mee voor een
  back-up die je wilt houden. Een schema, een bewaartermijn en een vaste plek zijn er nog niet (AUD-008).
- Herstel zet de audit eerst op slot: een auditregel die de app tijdens het herstel schrijft, wacht tot
  het herstel klaar is en gaat niet verloren.
- Een zaak ligt na het herstel bij het team en de consulent van vlak ervoor. Bestond het team nog niet in de back-up, dan komt het terug zonder
  leden, en `herstel.sh` noemt het. Weet de database het team niet meer, dan staat de zaak bij "Na herstel: team nagaan": wijs daar in het beheer een
  teamleider voor aan, die haar overdraagt aan het goede team (ADR-0035, aanvulling 2026-12-25). Welk team nieuwe zaken krijgt, is weer de keuze uit de
  back-up; kijk dat na in het beheer.
- Na elk herstel staat het betalen van bijzondere bijstand voor die gemeente stil. Het betaaljournaal blijft. De uitkeringsadministrateur gaat de betalingen na en zet het betalen weer aan
  (`docs/api/routes.md`, `/inkomen/betaalstop`; ADR-0049). Kende de database de back-up niet, dan leest het betaalproces eerst uit het
  financiële systeem wat er na de back-up is betaald, en zegt de uitkeringsadministrateur van elke gevonden betaling bij welke aanvraag ze hoort.
- Back-up en herstel gaan als beheerrol buiten de API om. Beide schrijven een auditregel in de
  gemeente, met de databaserol als actor (ADR-0012, aanvulling).

## Vernietigen

Het beheercommando dat vernietigt (R-036, ADR-0041), door een mens gestart. Er is geen CronJob: het systeem
vernietigt nooit uit zichzelf. Dit hoofdstuk beschrijft wat het systeem doet; de procesbeschrijving van de
Archiefregeling 2026 (art. 4.1) stelt de gemeente zelf vast [Q].

```sh
pnpm cluster:vernietig vlietdorp                      # proef: toont wat er zou gebeuren, verandert niets
pnpm cluster:vernietig vlietdorp --voer-uit           # vernietigt wat aan de beurt is; niet terug te draaien
pnpm cluster:vernietig vlietdorp --voer-uit --zaak=<nummer>   # alleen die zaak, met dezelfde toetsen
```

- Wat aan de beurt is: een afgeronde zaak die op de vernietigingslijst staat, met een akkoord van de teamleider dat
  niet vervallen is, getoetst op de echte klok op het moment zelf. Al het andere blijft staan, met een auditregel
  `vernietigen geweigerd` en de reden in de uitvoer.
- Eerst de database, per zaak een transactie: de lock, de verklaring van vernietiging, de auditregel `vernietigen`
  en het verwijderen. Daarna de objectopslag: elke versie van elk document, en dan pas is de verklaring compleet.
  Blijft er een object staan, dan eindigt het script met een fout; start het opnieuw.
- De pod is kortlevend (`kubectl run --rm`), met het image van de API op digest. Hij krijgt alleen het wachtwoord
  van de rol `vernietiger_<gemeente>` van die ene gemeente en, alleen met `--voer-uit`, de sleutel beheer van de
  objectopslag; niet de beheerrol van postgres. Het netwerkbeleid laat hem alleen bij postgres en de objectopslag.
  `controleer-afscherming.sh` toetst beide.
- Hoogstens 500 zaken per run; de uitvoer noemt nummers van zaken, redenen en aantallen.
- Een herstel uit een back-up van vóór de vernietiging vernietigt opnieuw wat een verklaring heeft
  (`pnpm cluster:oefen-herstel` oefent dat met een zaak die de oefening zelf maakt). De back-up zelf bevat de zaak
  nog.

## Bouwen

De realm-exports (`infra/keycloak/realms/`) en het init-script van postgres
(`infra/compose/init/`) worden gedeeld met compose en staan buiten deze map. Flux laadt die
binnen het artefact; met kubectl kan het alleen zonder load restrictor:

```
kubectl kustomize --load-restrictor LoadRestrictionsNone infra/k8s/overlays/lokaal/basis
kubectl kustomize --load-restrictor LoadRestrictionsNone infra/k8s/overlays/lokaal/platform
```

## Specificaties tegen het cluster

```
pnpm cluster:specificaties   # na pnpm cluster:op; ook in de CI-job cluster
```

Draait de specificaties via de browser tegen de werkplek en het portaal in het cluster (een inwoner
via het portaal), en de toegankelijkheidscheck (axe) tegen de werkplek en tegen het portaal (telefoon
en laptop), achter nginx met de echte headers en https (ADR-0006, ADR-0026). De scenario's in
`ALLEEN_VIA_DE_API` (`tests/scenarios.ts`) draaien hier niet; die staan in de omgevingstest.

- De testgegevens gaan via `kubectl port-forward` naar postgres, met TLS en `verify-full` zoals
  de API. Er komt geen testclient bij: de browser logt in via het formulier van Keycloak (M2).
- Chromium vertrouwt precies de certificaten van werkplek, portaal en Keycloak uit dit cluster.
- De tests zetten eigen wachtwoorden voor de testgebruikers. Aan het eind krijgt elke
  testgebruiker een vers wachtwoord, en dat staat op het scherm; die van `cluster:op` gelden dan
  niet meer.
- Eén run logt ongeveer 15 keer in. De BFF laat hoogstens 20 inlogpogingen per minuut per
  IP-adres toe (M4), en van buiten komt al het verkeer van één adres; wacht dus een minuut tussen
  twee runs.

## Inloglimiet achter nginx

```
bash scripts/cluster/controleer-inloglimiet.sh   # na pnpm cluster:op; ook in de CI-job cluster
```

Elke BFF (werkplek en portaal) telt het adres dat nginx achteraan in `X-Forwarded-For` zet
(`VERTROUWDE_PROXY_HOPS=1` in de overlay, dreigingsmodel D1); de controle loopt over beide. De controle stuurt van buiten inlogpogingen met steeds een ander
vervalst adres; die moeten na hoogstens 21 pogingen 429 krijgen. Daarna moet een poging van
binnen de pod van de app (een ander adres voor nginx) gewoon doorgaan. Een eigen teller per
echte client is hier niet te zien: van buiten is er maar één adres. De controle gebruikt de
inloglimiet van die minuut op.

- Vereist `pnpm install` en de regel voor `keycloak.localhost` hieronder.

## keycloak.localhost

In het cluster wijst `keycloak.localhost` via een rewrite in CoreDNS naar de Service `keycloak`,
zodat de issuer binnen en buiten het cluster gelijk is. Op de Mac lossen browsers en curl
`*.localhost` zelf op naar 127.0.0.1; andere programma's (Node, Python) niet. Voor
`pnpm cluster:specificaties` is één regel in `/etc/hosts` nodig (eenmalig, als beheerder):

```
echo "127.0.0.1 keycloak.localhost" | sudo tee -a /etc/hosts
```

## Bekend

- Keycloak draait in dev-modus met opslag in de pod: na een herstart zijn de realms opnieuw
  geïmporteerd en moeten de secrets van de clients `werkplek` en `portaal` en de wachtwoorden opnieuw gezet
  worden (`pnpm cluster:af` en `pnpm cluster:op`). [A]
- De images van postgres, Keycloak, de objectopslag en Mailpit zijn gelijk aan die in compose; Dependabot werkt beide plekken
  in één PR bij (groep `images-van-anderen`, LES-0013) en `scripts/ci/controleer-k8s-images.mjs` bewaakt dat ze gelijk
  blijven. Het node-image
  in `infra/kind/cluster.yaml` kent Dependabot niet; ophogen samen met kind.
