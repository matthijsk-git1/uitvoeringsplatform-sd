# ADR-0022: Container-images en supply chain: distroless, Trivy-scan, SBOM en cosign

- Status: besloten
- Datum: 2026-10-17
- Beslisser: Matthijs (akkoord op het plan voor week 4, 2026-10-17)

## Context

Week 4 van het PoC-plan: "Container-images scannen, SBOM maken en images ondertekenen"; in de
pipeline vanaf week 4: "Containerscan, SBOM, signing". Policy as code in het cluster komt na
week 4. [F]

Wat er al is: Trivy draait in CI op de repository (job `kwetsbaarheden`, op digest gepind,
ADR-0009) en scant ook misconfiguraties; Dependabot houdt actions en compose-images bij. [F]

Feiten (opgevraagd 2026-10-17):

- cosign v3.1.3 (2026-08-06, Apache-2.0, Sigstore) ondertekent en controleert images in een
  OCI-registry, met een sleutelpaar of zonder sleutel via OIDC. [F]
  (https://github.com/sigstore/cosign/releases/tag/v3.1.3)
- Trivy kan een image scannen en een SBOM maken in CycloneDX- of SPDX-formaat. [F]
- `nginxinc/nginx-unprivileged` (Apache-2.0) draait nginx zonder root; distroless-images van
  Google (Apache-2.0) bevatten alleen de runtime, zonder shell of pakketbeheer. [F]

## Opties

### Basisimage voor API en BFF

- **Distroless Node 24** (`gcr.io/distroless/nodejs24`), gebouwd in een stage met
  `node:24-alpine` en pnpm: geen shell, draait als `nonroot`, kleine aanvalsruimte. Tegen: geen
  shell om in te debuggen. [P]
- **`node:24-alpine`** ook als runtime: eenvoudiger debuggen. Tegen: shell en pakketbeheer in
  het image, meer bevindingen in de scan. [A]

### SBOM

- **Trivy** (CycloneDX), al in gebruik; geen nieuw gereedschap. [F]
- **Syft**: gangbaar, maar een extra tool. [F]

### Ondertekenen

- **cosign met een sleutelpaar per cluster** (variant 1 uit ADR-0021): het script maakt het
  sleutelpaar, ondertekent na de scan en controleert vóór de uitrol. Alleen lokaal. [P]
- **cosign zonder sleutel in CI** (GitHub OIDC, Rekor): sterker en zonder sleutelbeheer, maar
  alleen zinvol als CI de images publiceert (variant 2). [P]

## Besluit

- **Images**: API en BFF op distroless Node 24, gebouwd met `node:24-alpine` en pnpm 12.11.2
  (LES-0002); de werkplek op `nginxinc/nginx-unprivileged`. Basisimages op tag plus digest,
  bijgehouden door Dependabot (ecosystem `docker`). Elk image draait als niet-root, met een
  alleen-lezen root-bestandssysteem in het cluster.
- **Scan**: Trivy op elk image, in CI bij elke PR en in `cluster:op`; faalt op HIGH of CRITICAL,
  net als de bestaande job (`scripts/ci/kwetsbaarheden.sh`).
  _Aanvulling (2026-11-12, #157 punt 1): "elk image" bleek alleen de eigen images te zijn. Nu ook
  de images van anderen die het platform draait; zie de aanvulling van 2026-11-12 hieronder._
- **SBOM**: Trivy, CycloneDX, per image; in CI als artefact, in `cluster:op` naast het image.
- **Ondertekenen**: cosign v3.1.3 met een sleutelpaar per cluster; `cluster:op` controleert de
  handtekening met `cosign verify` vóór Flux uitrolt. Zonder sleutel in CI bij echte hosting.
  _Aanvulling (2026-11-12, #157): de sleutel per cluster is vervangen door keyless ondertekenen met
  een eigen Fulcio en TSA (ADR-0023); zie de uitvoeringsregel van 2026-10-20 hieronder._
- **IaC-scan**: de manifests in `infra/k8s/` vallen onder de bestaande Trivy-scan op
  misconfiguraties; geen Checkov (aanvulling op ADR-0005).
- Afdwingen dat het cluster alleen ondertekende images draait (Kyverno of de policy-controller
  van Sigstore) komt na week 4, met policy as code. _Aanvulling (2026-11-12, #157): dat is gedaan
  met de policy-controller van Sigstore (ADR-0023)._

## Aanvulling (2026-10-18, uitvoering)

Hoe het besluit is uitgevoerd (PR #56, #60, #61, #62, #65), met wat gemeten of anders gelopen is:

- [F] Eén `infra/images/Dockerfile` met een target per image; pnpm 12.11.2 via corepack in de
  buildstage (LES-0002). API en BFF op `gcr.io/distroless/nodejs24-debian13:nonroot`, de
  werkplek op `nginx-unprivileged` 1.30.6, alleen https.
- [F] Trivy ziet de Node-runtime in distroless niet als pakket; een nieuwe Node 24 komt alleen
  binnen via de digest die Dependabot bijwerkt.
- [F] De scan werkt: op 2026-10-17 faalde de job `images` op CVE-2026-77214 (HIGH) in
  `libexpat` van het nginx-image. Tot het basisimage de fix heeft, werkt de build `libexpat` zelf
  bij (#60). Dependabot blijft op Node 24 en op de stable-lijn van nginx (#61).
- [F] cosign zonder iets naar buiten: een signing-config zonder transparantielog en
  tijdstempeldienst (`infra/kind/cosign-signing-config.json`), en `verify` met
  `--insecure-ignore-tlog`. Bij het ondertekenen probeert cosign toch een trusted root bij TUF op
  te halen; het script draait cosign daarom achter een proxy die niet bestaat, met alleen
  localhost erbuiten. Met een andere sleutel faalt `verify`.
- [F] De SBOM gaat als cosign-attestatie (`--type cyclonedx`) naast het image in de registry, en
  in CI als artefact.
- [F] (2026-10-20) De sleutel per cluster is vervangen door keyless ondertekenen, met een eigen
  Fulcio en TSA en de bouwidentiteit uit Keycloak (ADR-0023). Handtekening en SBOM-attestatie
  staan in het nieuwe formaat; `cosign verify` controleert vóór de uitrol op identiteit en
  uitgever. `infra/kind/cosign-signing-config.json` is weg; `cluster:op` maakt de signing-config
  per cluster.
- [F] (2026-10-20) Eerste uitzondering op "faalt op HIGH of CRITICAL": KSV-0114 voor de
  policy-controller, met reden in `.trivyignore.yaml` (ADR-0023). Elke uitzondering geldt voor één
  bestand en vraagt akkoord.
- [F] De CSP van de werkplek werkt pas sinds #65 echt in de browser: daarvoor blokkeerde hij een
  `<style>` van de NL DS-knop en de eval-proef van Zod (LES-0006). De browsertests en axe draaien
  nu onder dezelfde headers.

## Aanvulling (2026-11-12, scan van de images van anderen)

Aanleiding: drift-check #157 punt 1. Het Besluit zegt "Trivy op elk image", maar `scripts/ci/images.sh`
scant alleen de eigen images (API, BFF, werkplek, portaal). Besluit van de eigenaar (Matthijs,
2026-11-12):

- [F] **Wat gescand wordt**: de images van anderen die het platform draait. Dat zijn de images in
  `infra/k8s/base/basis/`: postgres, Keycloak, SeaweedFS en Mailpit, op tag plus digest. Compose
  draait dezelfde (`scripts/ci/controleer-k8s-images.mjs`). De lijst komt uit de manifests, niet met
  de hand (`scripts/ci/images-van-anderen.mjs`, dezelfde herkenning van images als
  `controleer-k8s-images.mjs`). Een nieuw image in `base/basis` valt er dus vanzelf onder.
- [F] **Wat niet**: Fulcio, de TSA, socat, de registry en de policy-controller. Dat is gereedschap
  voor het lokale cluster (`infra/kind/`, de overlay `lokaal`), geen deel van het platform. Bij
  productie (ADR-0023) opnieuw bekijken.
- [F] **Hoe**: per image een SBOM (CycloneDX) en een scan op HIGH en CRITICAL, met hetzelfde gepinde
  Trivy-image (`scripts/ci/images-van-anderen.sh`). Trivy haalt het image zelf uit de registry
  (`--image-src remote`), voor `linux/amd64`. Geen nieuw gereedschap.
- [F] **Blokkerend op een pull request die zo'n image wijzigt, alleen op wat een fix heeft**: de
  workflow `.github/workflows/images-van-anderen.yml` scant op een pull request die
  `infra/compose/docker-compose.yml`, `infra/k8s/base/basis/` of de scan zelf raakt. Hij faalt op HIGH
  of CRITICAL waarvoor een fix bestaat. Zo wordt een Dependabot-bump met een nieuwe kwetsbaarheid niet
  groen. Een bevinding zonder fix noemt hij alleen: daar kan een pull request niets aan doen (besluit
  eigenaar 2026-11-12, optie 1). "Een fix" is: Trivy noemt een `FixedVersion`, of de status `fixed`.
  Dat filter zit in `scripts/ci/images-van-anderen.mjs`, niet in `--ignore-unfixed`. Eén scan dient
  zo de pull request en het rapport met alles, en de keuze is zonder Docker te testen. Trivy zelf
  houdt met `--ignore-unfixed` alleen de status `fixed` over (`pkg/flag/vulnerability_flags.go` van
  v0.76.1); de versie erbij is "bij twijfel blokkeren".
- [F] **Geen `paths:`, overslaan via `if`**: elke check op main is verplicht, en een verplichte check
  die door `paths:` niet start, blijft wachten. De workflow draait op elke pull request. De job `nodig`
  zet `git diff --name-only --no-renames` van base en head door
  `scripts/ci/images-van-anderen-nodig.sh` (ja of nee; bij twijfel, lege invoer of een fout: ja). De
  job `scan` draait als `nodig` ja zegt, faalt of overslaat (schedule, workflow_dispatch). Andere pull
  requests slaan de scan over; een overgeslagen job telt als geslaagd. Een nieuwe CVE in postgres
  hoort geen PR over iets anders rood te maken.
- [F] **Dagelijks op main, niet blokkerend, met een issue**: dezelfde workflow draait elke dag (en met
  de hand). Bij HIGH of CRITICAL, ook zonder fix, maakt of werkt de job `issue` één issue bij. Per
  bevinding staat erbij of er een fix is. Het issue heeft het label
  `kwetsbaarheid-image` (`scripts/ci/issue-images-van-anderen.sh`). Er is hoogstens één open issue;
  het krijgt alleen een nieuwe tekst en een comment als de bevindingen veranderen. Sluiten doet de
  eigenaar. De run zelf faalt niet op een bevinding; een scan die niet lukt, faalt wel. Alleen de job
  `issue` heeft `issues: write`; de scan zelf heeft alleen `contents: read`. Dat volgt het patroon van
  de drift-check (een issue met een label), maar die draait buiten deze repository; er was geen
  workflow om na te doen.
- [F] **Uitzonderingen**: in `scripts/ci/trivy/uitzonderingen-images.yaml`, los van
  `.trivyignore.yaml`. De lijst begint leeg. Elke uitzondering vraagt akkoord, een reden en een
  einddatum. Trivy kent daarvoor `statement` ("The reason for ignoring the finding") en `expired_at`
  ("The expiration date of the ignore finding. If `expired_at` is not set, the ignore finding is always
  valid"); na die datum telt Trivy de bevinding weer mee. Bron: de documentatie van Trivy v0.76.1,
  "Filtering", sectie `.trivyignore.yaml`, en de code die het bestand leest
  (https://github.com/aquasecurity/trivy/blob/v0.76.1/docs/guide/configuration/filtering.md en
  https://github.com/aquasecurity/trivy/blob/v0.76.1/pkg/result/ignore.go; gelezen 2026-11-12 in de
  module `github.com/aquasecurity/trivy@v0.76.1` via de Go-proxy). Trivy eist beide
  velden niet; `scripts/ci/controleer-uitzonderingen-images.mjs` wel, in `pnpm controle` en vóór de
  scan. Die faalt ook op een verlopen uitzondering: weghalen, of verlengen met akkoord.
- [F] **Waarom twee lijsten**: `.trivyignore.yaml` geldt voor de scan van de repository
  (misconfiguraties, paden in de repository) en heeft een blijvende uitzondering zonder einddatum
  (KSV-0114, ADR-0023). Een uitzondering voor een image is tijdelijk: tot de leverancier een fix
  heeft. Eén lijst zou KSV-0114 een einddatum geven of de einddatum voor images onvoldoende afdwingen.
- [F] _Aanvulling (2026-11-13)_: de job `scan` controleert op een pull request (en met de hand) ook de
  handtekening van SeaweedFS tegen de publieke Sigstore, vóór de scan
  (`scripts/ci/images-van-anderen-handtekening.sh`, cosign uit `scripts/ci/cluster-tools.sh`). Die
  controle stond eerst in `cluster:op`. Zie ADR-0023, aanvulling 2026-11-13.
- [A] Trivy noemt het YAML-ignorebestand "EXPERIMENTAL: This feature might change without preserving
  backwards compatibility". Bij een nieuwe versie van Trivy de tests en de eerste run nakijken.
- [F] **Eerste run** (run 43322646816, 2026-11-12): HIGH en CRITICAL in alle vier.
  - postgres 18.6: 63 unieke, waarvan ongeveer 15 met een fix (Go-stdlib in gosu, zlib1g); de rest is
    Debian 13 zonder fix.
  - Keycloak 26.8.2-2: 6, waarvan 1 met een fix (guava).
  - SeaweedFS 4.50: 3, alle met een fix.
  - Mailpit v1.32.0: 1, met een fix.
- [F] **Opgehoogd** in compose en `infra/k8s/base/basis/` samen (LES-0013). Elke digest is opgevraagd
  bij de registry van Docker Hub (HEAD op het manifest) en is gelijk aan wat de Hub-API noemt.
  - postgres 18.7, `sha256:9f4fd4aa918f52ae3d6f3b687f1de90d8f867cd4d520021545a9a50c120eae3b`
    (`PG_VERSION=18.7-1.pgdg13+2`, gebouwd 2026-11-12).
  - SeaweedFS 4.52, `sha256:57877e32bb90073b37dc109b438ba66e84fd5ed9ced5f5c04f56444ef243ce59`; gelijk
    aan Dependabot.
  - Mailpit v1.33.1, `sha256:aef2aacc11f075ec0fb6874275ee4a421e688e11a96ebb296134d1735c7761ce`.
  - Keycloak niet: quay.io is vanuit de sessie niet bereikbaar, en op Maven Central is 26.8.2 de
    nieuwste release (2026-11-05).
- [F] **Na de ophoging** (run 43329856366) bleven 30 bevindingen met een fix over. Elk van die fixes
  zit in geen uitgebracht image.
  - Mailpit v1.33.1: geen HIGH of CRITICAL.
  - SeaweedFS 4.52: `golang.org/x/net` v0.61.0 (CVE-2026-78661, opgelost in 0.62.0). Ook 4.53, de
    nieuwste release, heeft v0.61.0 (gezien in de Go-buildinfo van het image).
  - postgres 18.7: 26 in Go 1.24.6 van gosu 1.19 en 2 in zlib1g. 18.7 is het nieuwste image van
    postgres 18, gebouwd op 2026-11-12.
  - Keycloak 26.8.2-2: guava 33.6.0-jre (CVE-2026-102554, opgelost in 33.7.2).

  Daarvoor staan 30 uitzonderingen in `uitzonderingen-images.yaml`, elk per CVE en pakket (purl zonder
  versie), met reden en einddatum 2026-12-12. Daarna was de scan groen (run 43330580839): 128
  bevindingen zonder fix, die alleen in het dagelijkse issue staan.

- [F] **Uitzondering bij een fix die in geen uitgebracht image zit**: een uitzondering in
  `uitzonderingen-images.yaml`, elk apart, met reden en een einddatum van hoogstens 30 dagen (akkoord
  eigenaar 2026-11-12 voor deze situatie). Heeft een nieuwer image de fix wel, dan geen uitzondering
  maar ophogen.
- [A] Een purl zonder versie past bij elke versie van dat pakket (`pkg/purl/purl.go`, `Match`, Trivy
  v0.76.1). Een uitzondering geldt dus voor die CVE in dat pakket, in elk image, tot de einddatum. De
  versie staat er niet in omdat de exacte purl (epoch, qualifiers) hier niet na te gaan was.
- [Q] Heeft quay.io een Keycloak-image met guava 33.7.2 of nieuwer (een `26.8.2-3` of een 26.8.3)?
  De versie staat in ADR-0004. Vanuit de sessie was quay.io dicht; daarom niet zelf opgehoogd.

## Gevolgen

- Positief: elk image is gescand, heeft een SBOM en is ondertekend voordat het draait; Trivy
  blijft het enige scangereedschap.
- Aanvulling (2026-11-12, #157 punt 1): ondertekend zijn alleen de eigen images. De images van
  anderen (postgres, Keycloak, SeaweedFS, Mailpit) zijn gescand en hebben een SBOM, maar draaien op
  hun digest. Het gereedschap voor het lokale cluster wordt niet gescand (zie de aanvulling).
- Positief: distroless en niet-root verkleinen wat een aanvaller in een container kan.
- Negatief: cosign erbij op de machine van de ontwikkelaar; een sleutel per cluster bewijst de
  werkwijze, niet de herkomst uit CI.
- Aanvulling (2026-11-12, #157): er is geen sleutel per cluster meer. `cluster:op` ondertekent
  keyless met de bouwidentiteit uit de realm `bouw`, een eigen Fulcio en een eigen TSA (ADR-0023;
  de uitvoeringsregel van 2026-10-20 hierboven). [F] Herkomst uit CI (GitHub Actions als tweede
  uitgever) staat in ADR-0023 onder "Bij productie" als [Q].
- Negatief: zonder shell in de images is debuggen lastiger (`kubectl debug` met een ephemeral
  container).
- Omkeerbaarheid: hoog. Images zijn standaard OCI; ondertekenen en SBOM staan los van de app.
