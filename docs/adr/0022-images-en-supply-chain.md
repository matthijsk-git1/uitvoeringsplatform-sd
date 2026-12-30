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
- [F] **Geen `paths:`, overslaan via `if`** (sinds 2026-12-08 anders ingericht, zie de aanvulling van
  die datum): elke check op main is verplicht, en een verplichte check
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

## Aanvulling (2026-11-23, de eigen images en een bevinding zonder fix)

Stand van deze aanvulling: **besloten**, optie 2 (Matthijs, 2026-11-24; zie "Besluit" onderaan deze aanvulling).

### Aanleiding

- [F] Sinds 2026-11-23 faalt de job `images` op elke pull request en in de geplande run op `main` (run
  45223525985), en daarmee ook `cluster:op` in de job `cluster`. Trivy vindt in de images van API en BFF twee
  bevindingen met ernst HIGH in `libssl3t64` 3.5.7-1~deb13u3, uit het basisimage
  `gcr.io/distroless/nodejs24-debian13`: CVE-2026-107494 en CVE-2026-124709, beide met de status `affected` en
  zonder `FixedVersion` (run 45243200989).
- [F] `scripts/ci/images.sh` faalt op elke HIGH of CRITICAL in de eigen images, met of zonder fix, en kent geen
  uitzonderingen. Voor de images van anderen blokkeert een pull request alleen op een bevinding met een fix
  (aanvulling 2026-11-12). Elke check op `main` is verplicht: zolang dit duurt, wordt er niets gemerged.
- [F] Debian heeft voor trixie nog geen versie met een fix: de tracker noemt 3.5.7-1~deb13u3 (security) en
  3.5.9-1~deb13u1 "vulnerable" (https://security-tracker.debian.org/tracker/CVE-2026-107494 en
  .../CVE-2026-124709, gelezen 2026-11-23). Een pull request kan er dus niets aan doen.

### Wat de bevindingen zijn

- [F] **CVE-2026-124709**: "A QUIC server that rejects a stream opened by the peer may retain that stream's state
  for the lifetime of the connection" (OpenSSL Security Advisory 2026-11-17,
  https://openssl-library.org/news/secadv/20261117.txt). OpenSSL noemt de ernst Low; alleen 3.5 en nieuwer;
  opgelost in 3.5.10.
- [F] **CVE-2026-107494**: de QUIC-stack zet voor elk opnieuw verstuurd `NEW_CONNECTION_ID`-frame een
  `RETIRE_CONNECTION_ID` in de rij, zonder grens; "The earlier fix for CVE-2026-84784 was not complete" (Debian
  security tracker). Niet in het advies van 2026-11-17; de tracker noemt commits op de tak `openssl-3.5`, geen
  uitgebrachte versie.
- [F] Beide raken alleen de QUIC-implementatie van OpenSSL.

### Wat de images ermee doen (nagegaan 2026-11-23)

Op de digest waarop `infra/images/Dockerfile` pint (`sha256:9fc11f6e…`, platform `linux/amd64`), zonder Docker: de
lagen uit de registry, gecontroleerd op hun digest, en per ELF-bestand de gedeelde bibliotheken (`DT_NEEDED`). Niets
uitgevoerd.

- [F] `/nodejs/bin/node` (v24.22.3) heeft alleen `libdl`, `libstdc++`, `libm`, `libgcc_s`, `libpthread`, `libc` en
  de loader nodig, niet `libssl.so.3` of `libcrypto.so.3`. Geen ander programma in het image gebruikt ze; alleen
  `libssl.so.3` zelf en de engines van OpenSSL. De kwetsbare bibliotheek wordt door API en BFF dus niet geladen.
- [F] Node brengt een eigen, statisch gelinkte OpenSSL mee: de binary noemt `OpenSSL 3.5.9 29 Sep 2026`. Die ziet
  Trivy niet, en volgens het advies valt 3.5.9 onder CVE-2026-124709 (opgelost in 3.5.10).
- [F] QUIC in Node staat achter de vlag `--experimental-quic` (de vlag staat in de binary). Geen van onze apps
  gebruikt `node:quic`, en geen start of `NODE_OPTIONS` in de repository zet die vlag.
- [A] Daarmee is geen van beide bevindingen in onze images bereikbaar: de systeembibliotheek laadt niemand, en de
  ingebouwde OpenSSL doet geen QUIC zolang de vlag uit staat.
- [F] Een blinde vlek die de scan nu niet ziet: de OpenSSL in de Node-binary. Een Node-release met OpenSSL
  3.5.10 hoort in de gewone ophoging van Node (Dependabot, `infra/images`).

### Opties

1. **Wachten op Debian.** Niets veranderen; zodra trixie een fix heeft en distroless opnieuw is gebouwd, maakt
   Dependabot een pull request met de nieuwe digest. Voor: het beleid blijft zoals het is. Tegen: tot dan wordt
   niets gemerged; hoe lang dat duurt, weet niemand [Q].
2. **Een uitzondering per CVE voor de eigen images, met een einddatum** [P]. `images.sh` geeft Trivy
   `--ignorefile scripts/ci/trivy/uitzonderingen-images.yaml` mee, dezelfde lijst als voor de images van anderen,
   met dezelfde controle (`controleer-uitzonderingen-images.mjs`: reden en einddatum verplicht, faalt na de
   einddatum). Twee regels, elk beperkt tot `pkg:deb/debian/libssl3t64`, met als reden wat hierboven is nagegaan
   en een einddatum van hoogstens 14 dagen. Voor: merges kunnen door; de uitzondering verloopt vanzelf en komt dan
   weer boven. Tegen: een purl zonder versie past bij elke versie van het pakket (aanvulling 2026-11-12), dus de
   uitzondering geldt in elk image dat `libssl3t64` heeft, ook in de images van anderen. Het is ook de eerste
   uitzondering voor een eigen image.
3. **De eigen images behandelen als die van anderen**: een pull request blokkeert alleen op een bevinding met een
   fix; zonder fix alleen melden. Voor: geen uitzonderingen met de hand voor iets waar een pull request niets aan
   kan doen. Tegen: een structurele versoepeling. Zonder fix verdwijnt een bevinding in de eigen images uit beeld,
   tenzij ook die images in het dagelijkse issue komen; dat is meer werk.
4. **Een ander basisimage** (Node op Alpine). Gaat in tegen het besluit voor distroless hierboven, voor iets wat
   waarschijnlijk tijdelijk is; of Alpine de fix al heeft, is niet nagegaan [Q].

### Voorstel

- [P] Optie 1, zolang het blokkeren niet in de weg zit. Met optie 2 als terugval, op aanwijzing van de eigenaar:
  dan met een einddatum van hoogstens 14 dagen, en weghalen zodra de nieuwe digest van distroless binnen is.
- [P] Hoe dan ook: bij de volgende ophoging van Node kijken of de ingebouwde OpenSSL 3.5.10 of nieuwer is.

### Besluit (2026-11-24)

Op 2026-11-24 had trixie nog geen fix (Debian security tracker, `source-package/openssl`), en hielden alle open pull
requests op de job `images` stil. Besluit van de eigenaar (Matthijs, 2026-11-24): **optie 2**.

- [F] `scripts/ci/images.sh` geeft Trivy bij de scan `--ignorefile scripts/ci/trivy/uitzonderingen-images.yaml`
  mee, dezelfde lijst als de scan van de images van anderen. Reden en einddatum toetst `pnpm controle`
  (`controleer-uitzonderingen-images.mjs`); na de einddatum telt Trivy de bevinding vanzelf weer mee, ook in
  `cluster:op`. Geen extra aanroep van `node` in `images.sh`, zodat `cluster:op` er geen eis bij krijgt.
- [F] Twee uitzonderingen, per CVE, alleen `pkg:deb/debian/libssl3t64`, met als reden wat hierboven is nagegaan
  en als einddatum 2026-12-08 (14 dagen).
- [F] **Regel voor de eigen images**: een bevinding blokkeert, ook zonder fix. Een uitzondering alleen als het
  kwetsbare deel in het image aantoonbaar niet gebruikt wordt, per CVE, met een einddatum van hoogstens 14 dagen en
  akkoord van de eigenaar. De kop van `uitzonderingen-images.yaml` noemt die regel.
- [F] Gevolg: tot de einddatum staan deze twee CVE's in `libssl3t64` ook niet in het dagelijkse issue van de
  images van anderen (postgres en Keycloak zijn ook trixie). Daar blokkeerden ze toch al niet: ze hebben geen fix.
- [P] Weghalen zodra Dependabot een distroless-digest brengt met een `libssl3t64` met de fix; verlengen alleen met
  akkoord.

### Ook nodig voor een groene scan (2026-11-24)

Op dezelfde dag kwamen er bevindingen met een fix bij. Die vallen onder de bestaande regels (ophogen als een
nieuwer image de fix heeft; in een eigen image `apk upgrade`), dus zonder uitzondering:

- [F] **werkplek en portaal** (`nginxinc/nginx-unprivileged:1.30.6-alpine3.24`): CVE-2026-86144 in `libxml2` en
  zes CVE's in nginx 1.30.6, waarvan vier CRITICAL (o.a. use-after-free bij HTTP/2), gefixt in 1.30.7. Er is nog
  geen image van nginx-unprivileged met 1.30.7 (het laatste is van 2026-10-19), wel de pakketten op nginx.org. In
  `infra/images/Dockerfile`: `libxml2` in de bestaande `apk upgrade`, en nginx met de vier geïnstalleerde modules
  vast op 1.30.8-r1 uit de repository van nginx.org, getoetst met de sleutel die het basisimage al heeft.
- [F] **postgres 18.7**: veertien CVE's in krb5, gefixt in 1.21.3-5+deb13u2. postgres 18.7 is op 2026-11-24
  opnieuw gebouwd: digest `sha256:c699303802144847d238196173655dbbecf7a96aeca1565f2b02eb671a1f0b6b` (opgevraagd
  bij de registry van Docker Hub).
- [F] **Keycloak 26.8.2-2**: vijf CVE's in `java-21-openjdk-headless`. Opgehoogd naar `26.8.2-3` (ADR-0004).
  Daarmee is ook de [Q] hierboven over quay.io beantwoord: er is een `26.8.2-3`; of guava daarin 33.7.2 of nieuwer
  is, zegt de volgende scan.

## Aanvulling (2026-12-01, libzstd1 in het basisimage van API en BFF)

- [F] Sinds de geplande run van 2026-11-30 (run 46479743347) faalt de job `images`, en daarmee `cluster:op` in de job
  `cluster`, ook op de open pull requests van Dependabot: CVE-2026-124851 (HIGH) in `libzstd1` 1.5.7+dfsg-1, uit het
  basisimage `gcr.io/distroless/nodejs24-debian13` op de digest `sha256:9fc11f6e…`. De scan stopt bij het eerste image
  (API); de BFF heeft hetzelfde basisimage.
- [F] Debian heeft de fix: trixie (security) 1.5.7+dfsg-1+deb13u1, DSA-6657-1
  (https://security-tracker.debian.org/tracker/CVE-2026-124851, gelezen 2026-12-01).
- [F] De tag `nonroot` wijst bij de registry naar een nieuwere digest:
  `sha256:675c532423b908f9e56f9d60a4e62309b63cd2a3175acb90a46b96f7ee68e121` (opgevraagd 2026-12-01). Nagegaan zoals op
  2026-11-23, zonder Docker: de lagen uit de registry, elk gecontroleerd op zijn digest, niets uitgevoerd. Vier
  pakketten zijn nieuwer: `libzstd1` 1.5.7+dfsg-1+deb13u1, `libc6` 2.41-12+deb13u5, `base-files` 13.8+deb13u8 en
  `libssl3t64` 3.5.9-1~deb13u1. De andere tien zijn gelijk. Node is nog v24.22.3, met OpenSSL 3.5.9 in de binary.
- [F] Dit valt onder de bestaande regel (ophogen als een nieuwer image de fix heeft), dus zonder uitzondering:
  `infra/images/Dockerfile` pint API en BFF op de nieuwe digest. Er was geen pull request van Dependabot met deze
  digest. [A] Door het weekschema met een wachttijd van zeven dagen (ADR-0009).
- [F] De twee uitzonderingen voor `libssl3t64` blijven nodig: ook 3.5.9-1~deb13u1 heeft CVE-2026-107494 en
  CVE-2026-124709, zonder fix (Debian security tracker: "postponed", gelezen 2026-12-01). Wat op 2026-11-23 is
  nagegaan, geldt op de nieuwe digest ook: `/nodejs/bin/node` heeft `libssl.so.3` en `libcrypto.so.3` niet nodig
  (`DT_NEEDED`); alleen `libssl.so.3` zelf en de engines van OpenSSL gebruiken `libcrypto.so.3`. De reden in
  `uitzonderingen-images.yaml` noemt nu ook de nieuwe versie; purl en einddatum zijn niet veranderd.
- [F] Getoetst op 2026-12-01 met de gepinde Trivy (0.76.2), met de vlaggen en de uitzonderingenlijst van `images.sh`:
  de vier images op de nieuwe digest zonder bevinding; het image van de API op de oude digest faalt op
  CVE-2026-124851; de nieuwe digest zonder de lijst geeft alleen de twee bevindingen in `libssl3t64`. Dat was in de
  cloudsessie, met een wegwerpkopie van de Dockerfile die alleen het certificaat van de sessieproxy toevoegt:
  `images.sh` zelf kan daar niet bouwen. De job `images` in CI is de echte toets.
- [Q] De twee uitzonderingen verlopen op 2026-12-08. Heeft trixie dan nog geen fix, dan faalt `pnpm controle` op de
  verlopen uitzondering en de scan op de bevinding. Verlengen vraagt akkoord van de eigenaar.
  _Beantwoord (2026-12-05, drift): op 2026-12-03 verlengd tot 2026-12-17, met akkoord van de eigenaar (#246, commit
  `6f0158c`). Op dezelfde dag zijn de uitzonderingen met einddatum 2026-12-12 uit de aanvulling van 2026-11-12, voor
  zover nog nodig, verlengd tot 2027-01-02. De geldende einddatums staan in `uitzonderingen-images.yaml`; de datums in
  deze ADR zijn die van het moment van schrijven._

### Ook nodig voor een groene scan van de images van anderen (2026-12-01)

De pull request met deze ophoging (#303) raakt `uitzonderingen-images.yaml`, dus de job `scan` van de workflow
`images van anderen` draaide erop, en faalde op vier bevindingen met een fix (run 46641735612). De workflow `ci` was
op dezelfde commit groen, ook `images` en `cluster`.

- [F] **postgres 18.7**: CVE-2026-124851 in `libzstd1` en `zstd` 1.5.7+dfsg-1, dezelfde kwetsbaarheid als hierboven.
  De tag `18.7` wijst inmiddels naar een nieuwere build (2026-11-26, digest `sha256:64c8b0d3…`, opgevraagd bij Docker
  Hub), maar ook die heeft 1.5.7+dfsg-1: gescand met de gepinde Trivy. Er is geen `18.8`. Ophogen helpt dus niet.
- [F] **Keycloak 26.8.2-3**: CVE-2026-119373, CVE-2026-119379 en CVE-2026-119586 in `sqlite-libs` 3.34.1-11.el9_8,
  opgelost in 3.34.1-12.el9_9. 26.8.2-3 (2026-11-19) is het nieuwste image op quay.io; daarna is er alleen `nightly`.
- [F] Dat is de situatie van de aanvulling van 2026-11-12: een fix die in geen uitgebracht image zit. Vier
  uitzonderingen, elk per CVE, met reden en als einddatum 2026-12-31 (30 dagen). Akkoord van de eigenaar (Matthijs,
  2026-12-01).
- [F] Gevolg: de uitzondering voor CVE-2026-124851 noemt `pkg:deb/debian/libzstd1` zonder versie en past dus ook bij
  de eigen images. Die hebben sinds de ophoging hierboven de versie met de fix. Tot de einddatum zou een terugval
  naar de oude digest in de scan van de eigen images niet opvallen.
- [F] Getoetst op 2026-12-01 met de gepinde Trivy op de vier images van anderen en de beoordeling van
  `images-van-anderen.mjs` zoals op een pull request: geen bevinding met een fix meer; wat overblijft, heeft geen fix
  en blokkeert niet.
- [P] Weghalen zodra Dependabot een image van postgres of Keycloak met de fix brengt.

### OpenSSL in werkplek en portaal (2026-12-01, later op de dag)

- [F] Vanaf de run op `main` van 14:05 UTC (run 46663498128) faalt de job `images` opnieuw, en daarmee `cluster`:
  CVE-2026-124709 (HIGH) in `libcrypto3` en `libssl3` 3.5.9-r0 in de images van werkplek en portaal, met als fix
  3.5.9-r2. De run van 13:12 UTC was nog groen. [A] Trivy kent een kwetsbaarheid in een Alpine-pakket pas als Alpine
  een versie met de fix heeft; die is er sinds die middag.
- [F] Bestaande regel voor een eigen image (`apk upgrade`), dus zonder uitzondering: `libcrypto3` en `libssl3` staan
  nu in de `apk upgrade` van beide images in `infra/images/Dockerfile`.
- [F] Dit is dezelfde kwetsbaarheid als een van de twee uitzonderingen voor `libssl3t64`. Die uitzondering blijft
  nodig: ze geldt voor de images van API en BFF op Debian, en Debian heeft de fix nog niet.

### BusyBox in werkplek en portaal (2026-12-02)

- [F] De run op `main` van 08:06 UTC (run 46838275852, na de merge van #306) faalt in `images` en `cluster` op
  CVE-2026-140044 (HIGH) in `busybox`, `busybox-binsh` en `ssl_client` 1.37.0-r31, met als fix 1.37.0-r32. De run op
  de pull request van 07:44 UTC, op dezelfde inhoud, was groen.
- [F] Eerst opgelost met dezelfde regel als hierboven: de drie pakketten erbij in de lijst van de `apk upgrade`
  (commit `eec3bf0`). Lokaal getoetst: zonder de fix faalt de werkplek op precies deze bevinding, met de fix zijn
  werkplek en portaal schoon. Het besluit hieronder vervangt de lijst.
- [F] Dit is de derde keer in drie dagen dat `main` rood wordt zonder wijziging in de repo, door een fix die bij
  Debian of Alpine verschijnt (libzstd op 2026-11-30, OpenSSL op 2026-12-01, BusyBox op 2026-12-02). Elke keer was
  een commit met de hand nodig.
- [F] De vraag was: blijft de `apk upgrade` een lijst met pakketten, of wordt het een upgrade van alles? **Besluit
  van de eigenaar (Matthijs, 2026-12-02): alles bijwerken.** De images van werkplek en portaal draaien bij elke bouw
  `apk upgrade` zonder lijst. Een fix die Alpine uitbrengt, zit zo in de volgende bouw.
- [F] Wat blijft: nginx en zijn modules staan vast op 1.30.8 uit de repository van nginx.org (aanvulling 2026-11-24),
  tot het basisimage die fix heeft. De regel voor de eigen images verandert niet: een bevinding blokkeert, ook zonder
  fix.
- [F] Gevolg: de inhoud van het image kan per bouw verschillen zonder wijziging in de repo. Welke versies erin zitten,
  staat in de SBOM van die bouw; de job `cluster` toetst het gebouwde image met de rooktest en de specificaties. Dat
  was voor de pakketten op de lijst al zo: die gingen bij elke bouw naar de nieuwste versie.
- [F] Getoetst op 2026-12-02: beide images bouwen en de scan is schoon. De upgrade raakt 27 pakketten: de veertien van
  de lijst, nginx met zijn vier modules (vast op 1.30.8) en acht andere, waaronder `apk-tools`, `c-ares`,
  `ca-certificates`, `tzdata` en `zstd-libs`. nginx is 1.30.8 en draait als gebruiker 101.
- [F] Waar dit niet helpt: een kwetsbaarheid waarvoor Alpine nog geen fix heeft, en de images van API en BFF.
  Distroless heeft geen pakketbeheer; daar komt een fix alleen met een nieuwe digest (zoals op 2026-12-01).

## Aanvulling (2026-12-03, einddatum afgedwongen; #296)

- [F] De grens van 30 dagen (images van anderen, aanvulling 2026-11-12) en van 14 dagen (eigen images, aanvulling
  2026-11-23) was alleen afspraak: `controleer-uitzonderingen-images.mjs` toetste reden en einddatum, niet hoe ver
  die einddatum weg lag (#296 punt 1).
- [F] **Besluit van de eigenaar (Matthijs, 2026-12-03): de grens telt vanaf vandaag**, niet vanaf de datum van
  akkoord. De controle weigert een einddatum die verder dan 30 dagen na vandaag ligt, en verder dan 14 dagen voor een
  uitzondering onder de kop `# Eigen images`. Zo kan een regel niet stil worden verlengd: een latere einddatum faalt
  meteen. Er komt geen veld bij; het bestand blijft in de vorm van Trivy.
- [F] Een kop is een commentaarregel met twee spaties ervoor, tussen de uitzonderingen, en geldt tot de volgende kop.
  `test-controles.sh` toetst 30 en 31 dagen, 14 en 15 dagen onder de kop, en 30 dagen na een volgende kop.
- [F] Correctie op de aanvulling van 2026-11-23 ("postgres en Keycloak zijn ook trixie"): alleen postgres is Debian
  trixie. Keycloak draait op Red Hat UBI 9 (pakketten als `rpm`, met `el9` in de versie, zoals `sqlite-libs` en
  `java-21-openjdk-headless`). Voor de uitzonderingen op `libssl3t64` maakt dat niets uit: die purl past alleen bij
  Debian-pakketten (#296 punt 3).
- [F] De kopjes en redenen in `uitzonderingen-images.yaml` noemen het image dat draait: SeaweedFS 4.54 en Keycloak
  26.8.2-3. De uitzondering voor `golang.org/x/net` in SeaweedFS is weg sinds #319 (4.54 heeft v0.62.0); die voor
  `guava` in Keycloak is nog nodig (26.8.2-3 heeft 33.6.0-jre, nagegaan 2026-12-03).

## Aanvulling (2026-12-04, nginx alleen ophogen en Trivy 0.76.2; #296, #280)

- [F] **nginx alleen ophogen** (#296 punt 2). werkplek en portaal installeren nginx met zijn modules vast op 1.30.8-r1
  van nginx.org (aanvulling 2026-11-24). Brengt Dependabot een basisimage met nginx 1.30.8 of nieuwer, dan zou
  `apk add` nginx stil terugzetten, of gelijk laten terwijl de vaste versie overbodig is. De `RUN` in
  `infra/images/Dockerfile` toetst nu eerst de nginx van het basisimage (`apk version -t` tegen 1.30.8-r1) en laat de
  bouw falen als die niet ouder is: "haal de vaste versie van nginx weg". Zo komt de PR van Dependabot rood binnen in
  de job `images`, in plaats van stil een oudere nginx te draaien.
- [F] Getoetst op 2026-12-04 met hetzelfde basisimage (`nginx-unprivileged:1.30.6-alpine3.24`, digest
  `f5116ed4…`): de bouw slaagt en het image draait nginx 1.30.8. Dezelfde `RUN` op een image dat al 1.30.8-r1 heeft,
  faalt met die melding; ook 1.30.9-r1 en een onbekende versie worden geweigerd.
- [F] **Trivy 0.76.2** (#280 punt 2). De [A] uit de aanvulling van 2026-11-12 vraagt bij een nieuwe versie het gedrag
  van de uitzonderingen na te kijken. Nagegaan op 2026-12-04 in de modules `github.com/aquasecurity/trivy@v0.76.1` en
  `@v0.76.2` van de Go-proxy: `pkg/result` (waar `ignore.go` het bestand leest) en
  `docs/guide/configuration/filtering.md` zijn gelijk. Verschillen zitten alleen in `go.mod`/`go.sum` (bijgewerkte
  dependencies), het `Dockerfile` (Alpine 3.24.3) en de changelog. `statement`, `expired_at` en de purl zonder versie
  werken dus zoals in de bron van 0.76.1.
- [F] In de praktijk ook gezien op 2026-12-03 (#319): met 0.76.2 en `--ignorefile` vallen de bevindingen weg die een
  uitzondering met een purl zonder versie hebben (`pkg:apk/alpine/libssl3`, `pkg:apk/alpine/busybox`).
- [P] `scripts/ci/trivy/compose.yml` wijst bij het image naar deze controle, zodat een PR van Dependabot er zelf aan
  herinnert.

## Aanvulling (2026-12-08, de scan van de images van anderen op een pull request als job in `ci.yml`)

Akkoord van Matthijs op het plan (`docs/github-actions-kostenplan.md`, Q5), 2026-12-08.

- [F] De workflow `images van anderen` draaide op elke pull request, met de job `nodig` die alleen de
  gewijzigde paden bekeek. Die job duurde 9 seconden en kostte per run een minuut: 418 minuten in de
  30 dagen tot 2026-12-08, voor 422 runs waarvan er 66 echt scanden.
- [F] De scan op een pull request is nu de job `images-van-anderen` in `ci.yml`. De job
  `wijzigingen` beslist of hij draait, met hetzelfde script (`scripts/ci/images-van-anderen-nodig.sh`).
  De job `nodig` is weg. Wat de scan doet is niet veranderd: blokkerend op HIGH en CRITICAL met een
  fix, en eerst de handtekening van SeaweedFS (ADR-0023, aanvulling 2026-11-13).
- [F] `images-van-anderen-nodig.sh` zegt nu ook `ja` voor `.github/workflows/ci.yml`: daar staat de
  job.
- [F] `.github/workflows/images-van-anderen.yml` houdt de dagelijkse run op main en de handmatige run,
  met de job `issue`. Die workflow start niet meer op een pull request.
- [F] De job `scan` van de oude workflow stond niet in de verplichte checks van de ruleset `main`
  (gelezen via de API op 2026-12-08: `cluster`, `controles`, `geheimen`, `images`, `omgeving`, `sast`,
  `kwetsbaarheden`). De zin "elke check op main is verplicht" in de aanvulling van 2026-11-12 klopte
  voor deze job dus niet: een bump met een nieuwe kwetsbaarheid werd wel rood, maar niet
  tegengehouden. [P] Na de merge zet de eigenaar `images-van-anderen` in de ruleset als verplichte
  check. Dat kan pas daarna: een verplichte check die een branch nog niet heeft, blijft wachten.
- [A] Een overgeslagen job telt als geslaagd, ook voor een verplichte check (ADR-0021, aanvulling
  2026-11-12).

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

## Aanvulling (2026-12-05): een controle op de Node-versie in distroless

- Status: besloten (Matthijs, 2026-12-05: spoor 2, stap 3 van `docs/ontwerp/plan-vervolg-in-sporen.md`; H uit
  `docs/voortgang/review-week-4.md`).
- Aanleiding [F]: Trivy ziet de Node-runtime in `gcr.io/distroless/nodejs24-debian13` niet als pakket (zie de
  aanvulling van 2026-10-18). Een kwetsbaarheid in Node zelf bleef dus onzichtbaar; alleen Dependabot op de digest
  bracht een nieuwe Node binnen, zonder dat iets zei dat het nodig was.
- Besluit [F]: `scripts/ci/images.sh` vraagt na het bouwen de versie van Node in de images `api` en `bff`
  (`/nodejs/bin/node --version`) en legt die naast de releases van Node (`https://nodejs.org/dist/index.json`,
  `scripts/ci/controleer-node-versie.mjs`). Is er in dezelfde hoofdversie een nieuwere release met `security: true`,
  dan mist het image die fix. Een nieuwere release zonder `security` en een nieuwere hoofdversie tellen niet.
- Zeven dagen ruimte (akkoord Matthijs, 2026-12-05): de eerste zeven dagen na zo'n release een waarschuwing
  (`let op:`), daarna faalt de job `images`, zoals Trivy op een HIGH met een fix. Missen er meer, dan telt de oudste:
  een nieuwere beveiligingsrelease start de termijn niet opnieuw voor een fix die al te laat is (bevinding van de
  review op #364). Zo lang hebben distroless om opnieuw te bouwen en Dependabot om de
  digest bij te werken. [A] Geen meting van hoe lang distroless er gewoonlijk over doet.
- Bij twijfel falen [F]: zijn de releases niet te lezen, of geeft een image geen versie, dan faalt de controle.
- Wanneer [F]: de job `images` draait op elke pull request, op main en elke maandag in de schedule van `ci.yml`.
  Een beveiligingsrelease van Node wordt dus binnen een week zichtbaar, ook zonder pull request.
- Stand 2026-12-05 [F]: de digest `675c5324…` heeft Node v24.22.3, de nieuwste beveiligingsrelease van Node 24
  (2026-11-10); v24.23.0 (2026-11-30) is geen beveiligingsrelease.
- Borging [F]: `scripts/ci/test-controles.sh` met synthetische releases: de fix zit erin, alleen een release zonder
  `security` mist, binnen de zeven dagen een waarschuwing, daarna een fout, een andere hoofdversie, twee die missen
  (de oudste telt), geen versie, en releases die niet te lezen zijn.
- Omkeerbaarheid: hoog. De stap uit `images.sh` halen. [F]

## Aanvulling (2026-12-15, Node v24.24.0 in het basisimage van API en BFF)

Akkoord van Matthijs op het ophogen van de digest in een eigen pull request, 2026-12-15.

- [F] Sinds de geplande run op `main` van 2026-12-15 (run 49426444390) falen de jobs `images` en `cluster`, en
  daarmee `images` op elke pull request die images bouwt: `api` en `bff` hebben Node v24.22.3 en missen
  beveiligingsrelease v24.24.0 van 2026-12-07. De zeven dagen uit de aanvulling van 2026-12-05 zijn om. Er is
  niets in de repository veranderd; de controle deed wat ze moest doen.
- [F] v24.24.0 is de nieuwste release van Node 24 en de enige beveiligingsrelease na v24.22.3
  (`https://nodejs.org/dist/index.json`, gelezen 2026-12-15).
- [F] De tag `nonroot` van `gcr.io/distroless/nodejs24-debian13` wijst bij de registry naar
  `sha256:5fdb66b60fd1637afb585b529db7d4a3c58df77d6deecae93e6fb918844497fe` (opgevraagd 2026-12-15). Nagegaan zoals
  op 2026-12-01, zonder Docker: de index, het manifest van amd64 en de 22 lagen uit de registry, elk gecontroleerd
  op zijn digest, niets uitgevoerd. Negentien lagen zijn gelijk aan die van de oude digest.
  - Node is v24.24.0, met OpenSSL 3.5.10 in de binary (was v24.22.3 met 3.5.9); gelezen uit het bestand.
    `/nodejs/bin/node` heeft `libssl.so.3` en `libcrypto.so.3` nog steeds niet nodig (`DT_NEEDED`).
  - Twee van de veertien pakketten zijn nieuwer: `libc6` 2.41-12+deb13u6 (was deb13u5) en `libssl3t64`
    3.5.10-1~deb13u1 (was 3.5.9-1~deb13u1). De andere twaalf zijn gelijk.
  - Geen setuid- of setgid-bestand (1.295 bestanden), de gebruiker is 65532 en het startpunt `/nodejs/bin/node`.
- [F] `infra/images/Dockerfile` pint API en BFF op de nieuwe digest. Dit valt onder de bestaande regel (ophogen
  als een nieuwer image de fix heeft), dus zonder uitzondering. Er was geen pull request van Dependabot met deze
  digest.
- [F] `scripts/ci/controleer-node-versie.mjs` met de releases van 2026-12-15: v24.22.3 geeft de fout van de run,
  v24.24.0 geeft `ok`.
- [F] De nieuwe digest heeft ook de fixes waar drie uitzonderingen onder de kop "# Eigen images" op wachten:
  CVE-2026-107494 en CVE-2026-124709 (`libssl3t64`, opgelost in 3.5.10-1~deb13u1, DSA-6682-1) en CVE-2026-136270
  (`libc6`, opgelost in 2.41-12+deb13u6, DSA-6693-1; Debian security tracker, gelezen 2026-12-15).
- [F] Die uitzonderingen blijven toch staan, ongewijzigd. Een uitzondering geldt in elk image met de purl, en
  het gepinde `postgres:19.0` (`sha256:4ea94de5…`) heeft `libssl3t64` 3.5.9-1~deb13u1 en `libc6`
  2.41-12+deb13u5 (de lagen via `mirror.gcr.io`, op dezelfde manier nagegaan). [A] Zonder de uitzonderingen
  voor `libssl3t64` faalt de scan van de images van anderen op postgres: een HIGH met een fix. Niet getoetst.
- [Q] De twee uitzonderingen voor `libssl3t64` verlopen op 2026-12-17. Dan faalt `pnpm controle` op de verlopen
  uitzondering, en zonder uitzondering faalt de scan op postgres. Voor de eigen images zijn ze niet meer nodig;
  voor postgres is het een uitzondering voor een fix die in geen uitgebracht image zit, en die vraagt akkoord
  van de eigenaar.
- [F] Niet getoetst in de cloudsessie: het bouwen van de images en de scan met Trivy. Daar is geen Docker. De
  jobs `images` en `cluster` in CI zijn de toets.
- ~~[A]~~ Dependabot kwam niet met deze digest door het weekschema met een wachttijd van zeven dagen (ADR-0009):
  dat is precies de termijn van de controle. (Dat klopt niet; de oorzaak en het antwoord op de vraag hierna staan in
  de aanvulling van 2026-12-29.) ~~[Q]~~ Moet de wachttijd voor `/infra/images` korter, of de termijn
  van de controle langer, zodat `main` niet rood wordt voordat Dependabot kan komen?
- Omkeerbaarheid: hoog. Terug is de oude digest op de twee regels; dan faalt de controle op de Node-versie weer.

## Aanvulling (2026-12-17, verlopen uitzonderingen: postgres, Mailpit en SeaweedFS opgehoogd)

Akkoord van Matthijs, 2026-12-18 (#474): op de negen nieuwe uitzonderingen zoals ze in
`uitzonderingen-images.yaml` staan (acht hieronder, de negende onder de stand van 2026-12-18), en op het met de
hand ophogen van postgres, Mailpit en SeaweedFS binnen de wachttijd van Dependabot.

- [F] Sinds 2026-12-17 faalt `pnpm controle` op `main` en op elke pull request: de twee uitzonderingen voor
  `libssl3t64` (CVE-2026-107494 en CVE-2026-124709) zijn verlopen. Dit is de [Q] van 2026-12-15. De dagelijkse
  scan van 2026-12-17 (run 50038559103) faalde op dezelfde melding.
- [F] De tag `postgres:19.0` wijst sinds 2026-12-16 naar
  `sha256:ffa9a6909478743bc0d0ad74a0540bba05b2986730665aa4ad8b092ec0422553` (Docker Hub en `mirror.gcr.io`, gelezen
  2026-12-17). Nagegaan zoals op 2026-12-15, zonder Docker: de index, het manifest van amd64 en de twaalf lagen,
  elk gecontroleerd op zijn digest, niets uitgevoerd. Postgres is gelijk (19.0-2.pgdg13+1) en gosu ook (1.20, Go
  v1.24.6). Van de 148 pakketten zijn er negen nieuwer, uit drie bronpakketten: glibc (`libc6`, `libc-bin`,
  `libc-l10n`, `locales`: 2.41-12+deb13u6), openssl (`libssl3t64`, `openssl`, `openssl-provider-legacy`:
  3.5.10-1~deb13u1) en libzstd (`libzstd1`, `zstd`: 1.5.7+dfsg-1+deb13u1).
- [F] compose en `infra/k8s` pinnen postgres op die digest. Bestaande regel: heeft een nieuwer image de fix, dan
  ophogen. Zes uitzonderingen vervallen: `libssl3t64` (twee), glibc (CVE-2026-136270), `openssl` en
  `openssl-provider-legacy` (twee) en `libzstd1` en `zstd` (CVE-2026-124851). Onder de kop "# Eigen images" staat
  nu niets meer; de kop blijft, voor de grens van 14 dagen.
- [F] De scan is hier nagedaan met het programma uit het gepinde image van Trivy (`aquasec/trivy:0.77.0`, de lagen
  gecontroleerd op de digest uit `scripts/ci/trivy/compose.yml`), met dezelfde aanroepen als
  `images-van-anderen.sh` en het rapport van `images-van-anderen.mjs`. De images van Docker Hub kwamen via
  `mirror.gcr.io`, op dezelfde digest. Database van Trivy: 2026-12-17 13:12 UTC.
- [F] De scan van de images van anderen faalt sinds 2026-12-16 ook zonder de verlopen uitzonderingen. De
  dagelijkse run van die dag meldde 21 bevindingen met een fix (#246): de Go-stdlib en `golang.org/x/net` in
  Mailpit v1.34.1 en SeaweedFS 4.56, de Go-stdlib van gosu in postgres, en `passwd` en `login.defs` in postgres.
  Met de database van 2026-12-17 komen daar in Mailpit en SeaweedFS CVE-2026-97050 (stdlib) en CVE-2026-38754
  (busybox) bij.
- [F] Mailpit v1.35.1 (image van 2026-12-13, `sha256:1f1a1099…`) heeft geen enkele HIGH of CRITICAL. SeaweedFS
  4.58 (image van 2026-12-15, `sha256:f26673b1…`) heeft Go v1.27.5, OpenSSL 3.5.10 en de nieuwe busybox; er blijven
  twee bevindingen over, in `golang.org/x/net` v0.63.0 (opgelost in v0.64.0). Beide zijn de nieuwste release.
  compose en `infra/k8s` pinnen ze, onder dezelfde regel.
- [F] Daarmee vervallen ook de drie uitzonderingen voor Alpine (`libssl3` en `libcrypto3`, CVE-2026-107494 en
  CVE-2026-124709; busybox, CVE-2026-140044). werkplek en portaal werken Alpine bij elke bouw bij (aanvulling
  2026-12-02) en hadden ze niet nodig. In het basisimage van API en BFF (digest `5fdb66b6…`) vindt Trivy geen HIGH
  of CRITICAL.
- [F] De releasenotes van Mailpit v1.35.0 en v1.35.1 en van SeaweedFS 4.57 en 4.58 (GitHub, gelezen 2026-12-17; die
  van SeaweedFS voor ruim de helft, de pagina's zijn te lang) melden geen brekende wijziging. Wel strenger: Mailpit
  biedt SMTP-AUTH alleen nog binnen TLS aan, stuurt standaard geen TLS session tickets meer en laat hoogstens 100
  SMTP-verbindingen vanaf één adres toe; SeaweedFS toetst bij een ondertekende streaming upload elk deel, weigert
  met `-s3.region` een handtekening voor een andere regio en stopt bij de start als de KMS-instelling in
  `-s3.config` niet laadt. De kennisgever gebruikt geen SMTP-AUTH en `start.sh` zet geen `-s3.region`.
  [A] Kennisgever, API en de tests werken ongewijzigd met deze versies. Niet getoetst.
- [F] Acht nieuwe uitzonderingen, elk voor een fix die in geen uitgebracht image zit, tot 2027-01-02 (gelijk met de
  andere uitzonderingen voor gosu):
  - postgres:19.0, in gosu 1.20 met Go v1.24.6: CVE-2026-97044, CVE-2026-97047, CVE-2026-97048, CVE-2026-97049 en
    CVE-2026-97053 (opgelost in Go 1.26.12 en 1.27.5);
  - postgres:19.0, in `passwd` en `login.defs` 1:4.17.4-2: CVE-2026-150246 (opgelost in 1:4.17.5-0+deb13u1,
    DSA-6714-1; Debian security tracker, gelezen 2026-12-17). Misbruik vraagt een proces met rechten dat een tekst
    van de aanvaller als argument aan `usermod` geeft; het image heeft geen AccountsService, en de pod draait als
    uid 999 met `allowPrivilegeEscalation: false` en zonder capabilities;
  - SeaweedFS 4.58, in `golang.org/x/net` v0.63.0: CVE-2026-97044 en CVE-2026-97047.

  Voorgesteld op 2026-12-17. Akkoord van de eigenaar (Matthijs, 2026-12-18, #474); de redenen in het bestand
  noemen het.
- [F] Met de ophogingen en deze acht meldt de nagedane scan 73 bevindingen met HIGH of CRITICAL in de vier images,
  geen ervan met een fix. Zonder de acht zijn het er 82, waarvan negen met een fix.
- [P] De nieuwe uitzonderingen voor Go noemen de versie in de purl (`pkg:golang/stdlib@v1.24.6`,
  `pkg:golang/golang.org/x/net@v0.63.0`). [F] Getoetst met Trivy 0.77.0 op CVE-2026-97044: met de versie valt de
  bevinding in gosu weg en blijft dezelfde kwetsbaarheid in de stdlib v1.27.4 van SeaweedFS 4.56 staan; zonder
  versie valt ze in beide weg. Een uitzondering voor gosu verbergt zonder versie dus dezelfde kwetsbaarheid in
  Mailpit en SeaweedFS. [Q] De 26 oudere uitzonderingen voor `pkg:golang/stdlib` hebben geen versie; ook een versie
  geven bij de controle van 2026-12-30?
- [Q] Ophogen met de hand binnen de wachttijd van Dependabot (zeven dagen, ADR-0009): de digest van postgres is één
  dag oud, SeaweedFS 4.58 twee en Mailpit v1.35.1 vier. Dependabot brengt ze op zijn vroegst tussen 2026-12-20 en
  2026-12-23; tot dan blijft `pnpm controle` of de scan rood. Op 2026-12-15 gaf de eigenaar akkoord op het
  met de hand ophogen van distroless; voor deze drie is het opnieuw gevraagd.
  _Beantwoord (2026-12-18): akkoord van de eigenaar op het met de hand ophogen van deze drie (#474)._
- [F] De kop `# postgres:18.7` in het bestand heet nu `# postgres:19.0`. De redenen van de 26 oudere
  uitzonderingen eronder noemen nog postgres 18.7 en gosu 1.19; ze zijn niet aangeraakt.
- [F] De handtekening van SeaweedFS 4.58 is bevestigd met `scripts/ci/images-van-anderen-handtekening.sh` en cosign
  v3.1.3 (uit `scripts/ci/cluster-tools.sh`, op de vaste checksum): ondertekend door de release-workflow van
  seaweedfs/seaweedfs op `refs/tags/4.58`.
- [F] Niet getoetst in de cloudsessie (geen Docker): de omgeving en het cluster met de nieuwe images, en het bouwen
  van de eigen images. De jobs `omgeving`, `cluster`, `images` en `images-van-anderen` zijn de toets.
- Omkeerbaarheid: hoog. Terug zijn de oude tag en digest op zes regels en de negen uitzonderingen; dan faalt de
  controle op de verlopen uitzondering weer, en de scan op de bevindingen van 2026-12-16.

### Stand 2026-12-18: busybox in Mailpit en SeaweedFS

- [F] Met de database van Trivy van 2026-12-18 07:06 UTC meldt de nagedane scan een nieuwe bevinding met een fix:
  CVE-2026-124747 (HIGH) in `busybox`, `busybox-binsh` en `ssl_client` 1.38.0-r9 (Alpine 3.25) in Mailpit v1.35.1 en
  SeaweedFS 4.58, opgelost in 1.38.0-r12. Er is geen nieuwere release van Mailpit of SeaweedFS, en geen nieuwere
  digest van `postgres:19.0` (Docker Hub, gelezen 2026-12-18).
- [F] Een negende uitzondering, tot 2027-01-02, voor een fix die in geen uitgebracht image zit. Voorgesteld op
  2026-12-18. Akkoord van de eigenaar (Matthijs, 2026-12-18, #474); de reden noemt het.
- [F] Ook deze purls noemen de versie (`pkg:apk/alpine/busybox@1.38.0-r9`). Het basisimage van werkplek en portaal
  heeft dezelfde kwetsbaarheid in busybox 1.37.0-r31 (Alpine 3.24, opgelost in 1.37.0-r35); daar brengt
  `apk upgrade` de fix bij de bouw. Getoetst: met de uitzondering in het bestand meldt Trivy de bevinding in dat
  basisimage nog steeds.
- [F] Met de negen meldt de nagedane scan weer 73 bevindingen met HIGH of CRITICAL, geen ervan met een fix. In het
  basisimage van API en BFF vindt Trivy ook met deze database geen HIGH of CRITICAL.

## Aanvulling (2026-12-22, glibc in het basisimage van API en BFF)

- [F] Sinds 2026-12-22 meldt Trivy CVE-2026-146838 (HIGH, zonder fix) in `libc6` 2.41-12+deb13u6 in
  `gcr.io/distroless/nodejs24-debian13`. De jobs `images` en `cluster` blokkeren daarop, op elke branch. De gepinde
  digest (`5fdb66b6...`) is de nieuwste, dus ophogen kan niet. Debian heeft de fix alleen in sid; Debian 12 is ook
  kwetsbaar (Debian-tracker, gelezen 2026-12-22).
- [F] De fout zit in `wcrtomb` en `wcsrtombs` van glibc, onder een locale met de tekenset CP1255. Debian noemt het een
  klein probleem (`no-dsa`).
- [F] Nagegaan in de lagen van de gepinde digest, amd64 en arm64: er staat geen localebestand in het image en het zet geen
  `LANG` of `LC_*`. Alleen de omzetter van glibc zelf (`gconv/CP1255.so`) is er. Node roept `wcrtomb` en
  `wcsrtombs` niet aan; `libstdc++` noemt `wcrtomb` en `wcsnrtombs` wel. Zonder localebestand kan geen proces een locale met
  CP1255 kiezen, dus het kwetsbare deel wordt niet bereikt.
- [F] Een uitzondering onder `# Eigen images`, met `expired_at: 2027-01-05`: ze geldt tot en met 4 januari. Akkoord van de
  eigenaar (Matthijs, 2026-12-22, #527). Daarna telt de bevinding weer mee.
- [F] Getoetst met Trivy 0.77.0 op de SBOM van het basisimage: met de purl op deze versie valt de bevinding weg, met een
  andere versie in de purl blijft ze staan.
- [F] `postgres:19.0` heeft dezelfde versie van `libc6`; daar verdwijnt de bevinding op dat ene pakket ook uit het rapport.
  Bij `libc-bin`, `libc-l10n` en `locales` blijft ze staan, dus het rapport noemt haar nog. Ze blokkeert daar niet, want er is
  geen fix.
- Omkeerbaarheid: hoog. Komt er een digest met een nieuwere `libc6`, dan ophogen en de uitzondering weghalen.

## Aanvulling (2026-12-22, Keycloak 26.8.4 en twee uitzonderingen voor sqlite)

- [F] De job `images-van-anderen` blokkeert sinds 2026-12-22 op `quay.io/keycloak/keycloak:26.8.3-0`: glibc en
  `sqlite-libs` hebben bevindingen met HIGH waarvoor Red Hat een fix heeft.
- [F] Keycloak gaat naar 26.8.4-0 (quay.io, 2026-12-21), in compose en k8s met dezelfde tag en digest. Dat lost de
  bevindingen in glibc op, en ook 16 CVE's in Keycloak zelf. Het is een ophoging binnen de wachttijd van zeven dagen uit
  ADR-0009; akkoord van de eigenaar (Matthijs, 2026-12-22, #527).
- [F] Wat blijft: CVE-2026-154739 en CVE-2026-154740 in `sqlite-libs` 3.34.1-12.el9_9. Red Hat heeft de fix in
  3.34.1-13.el9_9 (RHSA-2026:120656, 2026-12-21), maar geen uitgebracht Keycloak-image heeft hem.
- [F] Nagegaan in de lagen van het image, amd64 en arm64: alleen `libsoftokn3` van NSS en vier losse testprogramma's van
  NSS gebruiken `libsqlite3`, en er zijn geen setuid-bestanden. Misbruik vraagt eigen SQL of een vervalste
  SQLite-database.
- [F] Twee uitzonderingen, met `expired_at: 2027-01-02`: ze gelden tot en met 1 januari. Akkoord van de eigenaar
  (Matthijs, 2026-12-22, #527). De purl noemt de versie, dus een nieuwere `sqlite-libs` valt er niet onder.
- [F] Getoetst met Trivy 0.77.0 op de SBOM van het nieuwe image: met de twee uitzonderingen blijft geen bevinding met
  HIGH of CRITICAL en een fix over. De omgeving en het cluster met dit image toetst de CI.
- Omkeerbaarheid: hoog. Komt er een image met de nieuwe `sqlite-libs`, dan ophogen en de twee uitzonderingen weghalen.

## Aanvulling (2026-12-23, Keycloak 26.8.4-2)

- [F] De job `images-van-anderen` blokkeert sinds 2026-12-23 op `quay.io/keycloak/keycloak:26.8.4-0`: CVE-2026-149235
  (HIGH) in `nspr` 4.39.0-7.el9_8 en in `nss`, `nss-softokn`, `nss-softokn-freebl`, `nss-sysinit` en `nss-util`
  3.124.0-7.el9_8. Red Hat heeft de fix in 4.39.0-8.el9_8 en 3.124.0-8.el9_8.
- [F] Keycloak gaat naar 26.8.4-2 (quay.io, 2026-12-23), in compose en k8s met dezelfde tag en digest. Het is een ophoging
  binnen de wachttijd van zeven dagen uit ADR-0009; akkoord van de eigenaar (Matthijs, 2026-12-23, #556).
- [F] Nagegaan in de pakketlijst van het image, amd64 en arm64: de zes pakketten hebben de versie met de fix, en
  `sqlite-libs` staat op 3.34.1-13.el9_9. Dat is de versie met de fix voor CVE-2026-154739 en CVE-2026-154740, dus de
  twee uitzonderingen van 2026-12-22 zijn weg.
- [F] Niet getoetst in de cloudsessie: een scan van dit image met Trivy, en de omgeving en het cluster met dit image. De
  jobs `images-van-anderen`, `omgeving`, `omgeving-browser` en `cluster` zijn de toets.
- Omkeerbaarheid: hoog. Terug zijn de oude tag en digest op drie regels en de twee uitzonderingen; dan blokkeert de scan
  weer op CVE-2026-149235.

## Aanvulling (2026-12-28, uitzonderingen verlengd en opgeruimd; postgres en SeaweedFS 4.59)

- [F] Op 2026-12-28 stonden er 41 uitzonderingen in `uitzonderingen-images.yaml`. Drie verlopen op 2026-12-31, 37 op
  2027-01-02 en één op 2027-01-05. Een uitzondering geldt op haar einddatum al niet meer (middernacht UTC), en dan faalt
  `pnpm controle` op `main` en op elke pull request.
- [F] **Besluit van de eigenaar (Matthijs, 2026-12-28): verlengen wat nog nodig is, de rest weghalen, en postgres en
  SeaweedFS ophogen.** Verlengen met 30 dagen, die voor de eigen images met 14 dagen.
- [F] Vijf vervallen omdat Keycloak 26.8.4-2 de fix al heeft: guava 33.7.2-jre (CVE-2026-102554), `sqlite-libs`
  3.34.1-13.el9_9 (CVE-2026-119373, CVE-2026-119379 en CVE-2026-119586) en glibc 2.34-290.el9_9.3 (CVE-2026-136270).
- [F] compose en `infra/k8s` pinnen `postgres:19.0` op `sha256:a3b48114…` (op Docker Hub sinds 2026-12-22). Van de pakketten
  in de SBOM verschillen er twee met de vorige digest: `passwd` en `login.defs`, nu 1:4.17.5-0+deb13u1. Postgres is gelijk
  (19.0-2.pgdg13+1). CVE-2026-150246 vervalt.
- [F] compose en `infra/k8s` pinnen SeaweedFS 4.59 (2026-12-21, `sha256:99e4fa17…`), met `golang.org/x/net` v0.65.0 en
  busybox 1.38.0-r13. De twee uitzonderingen voor `golang.org/x/net` vervallen. In de releasenotes (GitHub, gelezen
  2026-12-28) staat geen wijziging die als brekend is gemerkt. [A] API, herstel en vernietigen werken ongewijzigd met 4.59.
- [F] CVE-2026-97047 in de Go-stdlib van gosu heeft in de database van Trivy nu MEDIUM. De scan kijkt naar HIGH en CRITICAL,
  dus ook die uitzondering vervalt. Komt ze terug als HIGH, dan blokkeert ze weer en vraagt ze opnieuw akkoord.
- [F] Er blijven 32 uitzonderingen, elk nagegaan met een scan zonder uitzonderingen:
  - 30 voor de Go-stdlib in gosu, tot 2027-01-27: ook de nieuwste build van `postgres:19.0` heeft gosu 1.20 met Go v1.24.6;
  - busybox in Mailpit (CVE-2026-124747), tot 2027-01-27: v1.35.1 is de nieuwste release en heeft 1.38.0-r9. SeaweedFS
    heeft deze uitzondering niet meer nodig;
  - glibc in de eigen images (CVE-2026-146838), tot 2027-01-11: de gepinde digest van distroless is nog de nieuwste, en
    Debian 13 heeft geen fix (Debian-tracker, gelezen 2026-12-28).
- [F] De scan is nagedaan met het programma uit het gepinde image van Trivy (0.77.0, gecontroleerd op de digest), database
  van 2026-12-28 07:15 UTC. Met de 32 blijven er in de vier images 86 bevindingen met HIGH of CRITICAL over, geen ervan met
  een fix. Het basisimage van API en BFF heeft er geen.
- [F] Het ophogen valt voor postgres nog binnen de wachttijd van zeven dagen uit ADR-0009: de digest staat er zes dagen.
- [F] Niet getoetst in de cloudsessie (geen Docker): de handtekening van SeaweedFS 4.59, en de omgeving en het cluster met de
  nieuwe images. De jobs `images-van-anderen`, `omgeving`, `omgeving-browser` en `cluster` zijn de toets.
- [Q] De 26 oudere uitzonderingen voor `pkg:golang/stdlib` hebben nog steeds geen versie in de purl (vraag van 2026-12-17).
- Omkeerbaarheid: hoog. Terug zijn de oude digest van postgres, de oude tag en digest van SeaweedFS en de vervallen
  uitzonderingen.

## Aanvulling (2026-12-29, Dependabot en distroless; Trivy 0.77.0; #473)

- Status: voorstel tot de merge. Aanleiding: drift-check #473, punt 2 en 3. De andere punten: 1 en 4 waren al opgelost
  (aanvullingen van 2026-12-17 en 2026-12-28), 5 staat in `docs/dreigingsmodel/cluster.md`.

### Waarom Dependabot niet met een nieuwe digest kwam

- [F] De wachttijd was de oorzaak niet. Van `gcr.io` kent Dependabot geen publicatiedatum en dan slaat hij de wachttijd
  over: "No verified registry publication date source for gcr.io; skipping cooldown" (log van elke bekeken run voor
  `/infra/images`, en de waarschuwing in #167).
- [F] De oorzaak is een gesloten pull request. Op 2026-11-27, 2026-12-04 en 2026-12-11 zag Dependabot een nieuwe digest, maar
  meldde: "Pull request #167 already exists for distroless/nodejs24-debian13 with latest version nonroot" (runs 46014062264,
  47351608694 en 48799979776). #167 is op 2026-11-12 door Dependabot zelf gesloten, zonder merge, omdat de digest toen met de hand
  was opgehoogd. Hij staat nog in de lijst `existing-pull-requests` die Dependabot meekrijgt.
- [F] Bij een gewoon image is dat geen probleem: een nieuwe versie heeft een andere naam. Bij distroless is de versie altijd
  `nonroot`, dus houdt één gesloten pull request elke volgende digest tegen. Sinds #167 kwam er dan ook geen meer.
- [F] Distroless zelf is snel. Van de nieuwe digests van de tag `nonroot` sinds augustus 2026 is de Node-versie uit de laag gelezen,
  met de uploaddatum van de registry (2026-12-29): v24.22.1 (release 2026-10-20) op 2026-10-21, v24.22.3 (2026-11-10) op
  2026-11-11 en v24.24.0 (2026-12-07) op 2026-12-09.

### Besluit

- [P] Distroless krijgt in `.github/dependabot.yml` een eigen groep. Voor een groep krijgt Dependabot een andere lijst mee,
  `existing-group-pull-requests`. [F] Daarin staat bij `images-van-anderen` alleen de open pull request (#475) en niet de gesloten
  #287 (run 51797854259 van 2026-12-25). [A] Een groep werkt ook als alleen de digest verandert: dat is hier nog niet gezien.
  De eerstvolgende digest van distroless na de merge is de toets.
- [P] Dependabot kijkt voor `/infra/images` elke werkdag in plaats van elke week. Een release, hoogstens twee dagen
  distroless en een weekend blijven zo binnen de zeven dagen van de controle; met een week ertussen niet.
- De termijn van zeven dagen (akkoord 2026-12-05) en de wachttijd voor node en nginx (ADR-0009) blijven zoals ze zijn.
- [F] Nadeel: vaker een pull request. Van 2026-08-03 tot en met 2026-12-09 kwamen er op 21 dagen nieuwe digests, dus ongeveer vijf
  per maand; de meeste zonder nieuwe Node.
- Vangnet [F]: blijft Dependabot toch weg, dan faalt de controle op de Node-versie na zeven dagen, zoals op 2026-12-15. De melding zegt
  nu ook hoe het met de hand gaat.

Andere opties:

1. Alleen de groep, en 14 in plaats van 7 dagen ruimte. Voor: geen extra pull requests. Tegen: een lek in Node mag een week
   langer blijven staan. [P]
2. Niets veranderen en ophogen als `main` rood is. Tegen: elke pull request die images bouwt, wacht dan mee. [P]
3. Een kortere wachttijd, het voorstel uit #473. Lost niets op: voor distroless geldt ze niet. [F]

### Trivy 0.77.0 nagekeken

- [F] De [A] uit de aanvulling van 2026-11-12 vraagt bij een nieuwe Trivy het gedrag van de uitzonderingen na te kijken. Dependabot
  bracht 0.77.0 op 2026-12-08 (#412), en dat was niet gebeurd. Nagegaan op 2026-12-29 in de modules
  `github.com/aquasecurity/trivy@v0.76.2` en `@v0.77.0` van de Go-proxy:
  - `pkg/result` leest er een soort bij, `crypto`; het filteren van `vulnerabilities` is gelijk, met `statement`, `expired_at` en
    purls. `pkg/purl` is gelijk;
  - een te lange regel geeft nu een fout, maar alleen in een plat `.trivyignore`, dat de repository niet heeft;
  - `docs/guide/configuration/filtering.md` beschrijft alleen `crypto` erbij.
- [F] In de praktijk al gezien met 0.77.0: purls met en zonder versie laten hun bevinding wegvallen (aanvullingen van 2026-12-17, 2026-12-22
  en 2026-12-28).
- [P] De opmerking in `scripts/ci/trivy/compose.yml` was een geheugensteun en werkte niet. Daar staat nu een regel
  `# nagekeken: 0.77.0`, en `scripts/ci/controleer-uitzonderingen-images.mjs` faalt als het image een andere versie heeft
  (`scripts/ci/test-controles.sh`). Een pull request van Dependabot voor Trivy blijft dus rood tot iemand `pkg/result`, `pkg/purl` en
  `filtering.md` tussen de twee versies heeft vergeleken en de regel bijwerkt. Nadeel: ook een kleine update van Trivy vraagt zo
  een paar minuten werk.
- Omkeerbaarheid: hoog. Terug is het oude blok in `dependabot.yml` en de controle eruit.
