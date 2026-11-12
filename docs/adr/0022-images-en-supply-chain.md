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

## Gevolgen

- Positief: elk image is gescand, heeft een SBOM en is ondertekend voordat het draait; Trivy
  blijft het enige scangereedschap.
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
