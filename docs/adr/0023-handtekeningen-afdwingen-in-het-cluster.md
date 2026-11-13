# ADR-0023: Handtekeningen afdwingen in het cluster: keyless met een eigen Fulcio en TSA

- Status: besloten
- Datum: 2026-10-20
- Beslisser: Matthijs

## Context

Review week 4, punt B: het cluster dwingt handtekeningen niet af. `cluster:op` controleert de
handtekening met `cosign verify` vóór Flux uitrolt (ADR-0022), maar wie daarna met kubectl een
ander image zet, wordt niet tegengehouden. [F] ADR-0022 schoof policy as code door naar na week
4, met Kyverno of de policy-controller van Sigstore als kandidaten, en noemde keyless
ondertekenen in CI voor echte hosting. [F]

Wat de oplossing in dit cluster moet kunnen (ADR-0021, ADR-0022):

- niets naar buiten: geen openbare transparantielog (Rekor) en geen TUF; [F]
- werken met de registry naast het cluster. Die is http, en heet op de Mac `localhost:5001`; in
  het cluster wijst `localhost` naar de pod zelf; [F]
- draaien onder Pod Security `restricted`, met weinig geheugen (Mac met 8 GB, Docker 6 GB, het
  cluster gebruikt ongeveer 2,2 GiB); [F]
- uitgerold worden door Flux zonder helm-controller (`source-controller` en
  `kustomize-controller`). [F]

Twee proeven op het lokale cluster, op 2026-10-19 en 2026-10-20. Getoetst met
`kubectl run --dry-run=server`: dat doorloopt de admission webhooks zonder dat er een pod start.
Wat gelukt is, ook met een echte herstart van de API. [F]

### Proef 1: een sleutel per cluster (zoals nu)

**Sigstore policy-controller v0.15.1** (2026-03-26, Apache-2.0), uit de Helm-chart
`policy-controller` 0.10.8 (die noemt v0.13.1; het image op digest vervangen door v0.15.1) [F]:

- Handtekening in het nieuwe formaat (de bundle van cosign v3, zoals nu): geweigerd, "no
  signatures found". Een attestatie in dat formaat met een sleutel: geweigerd, "when using the new
  bundle format, the authority must be keyless". Dat staat ook zo op `main`.
- Handtekening in het oude formaat: toegelaten. Zonder handtekening, met een andere sleutel of een
  onbekend image (`no-match-policy: deny`): geweigerd.
- cosign v3.1.3 meldt bij het oude formaat: "Flag --new-bundle-format has been deprecated, this
  will be the only supported format in future versions".

**Kyverno v1.19.1** (2026-09-10, Apache-2.0), uit `install.yaml` van de release [F]:

- Vier controllers, samen 190 MiB.
- `ClusterPolicy` met `verifyImages`: hetzelfde beeld, alleen het oude formaat. Kyverno meldt:
  "kyverno.io/v1 ClusterPolicy is deprecated and will be removed in a future release".
- `ImageValidatingPolicy`, de opvolger: elk geval geweigerd, omdat hij het image zelf ophaalt bij
  `localhost:5001`: "dial tcp [::1]:5001: connect: connection refused".
- Een fout met onze combinatie (sleutel, geen transparantielog, nieuw formaat) is gesloten in
  issue #17363; de fix zit nog in geen gewone release (v1.19.2 is op 2026-10-17 een release
  candidate).

### Proef 2: keyless, met een eigen Fulcio en TSA

Opzet [F]:

- **Keycloak**: een realm `bouw` met een client `sigstore` met service-account. Het token heeft
  audience `sigstore` en een geverifieerd e-mailadres `bouw@uitvoeringsplatform.test`: dat is de
  bouwidentiteit.
- **Fulcio v1.9.0** (2026-10-05, Apache-2.0): vertrouwt alleen de realm `bouw` (`oidc-issuers`,
  type `email`). Hij draait zonder CT-log: `--ct-log-url` leeg, zie `cmd/app/serve.go`. In de
  proef met een CA in het geheugen (`--ca ephemeralca`).
- **Timestamp Authority v2.1.5** (2026-10-19, Apache-2.0): in de proef met een sleutel in het
  geheugen (`--timestamp-signer memory`), zonder NTP-controle.
- Fulcio en de TSA als containers naast het cluster, op 127.0.0.1. Er is geen Rekor.
- De vertrouwde gegevens (de CA van Fulcio en de keten van de TSA) als `trusted_root.json` voor
  cosign, en als `TrustRoot` voor de policy-controller.
- cosign v3.1.3 ondertekent met `--identity-token` (het token van Keycloak) en een signing-config
  met alleen `caUrls` en `tsaUrls`, in het nieuwe formaat.

Uitkomsten [F]:

| Geval                                                                                   | Uitkomst                                                                               |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Handtekening in het nieuwe formaat, door de policy-controller gecontroleerd             | geweigerd: "bundle support for image signatures is not yet implemented"                |
| SBOM-attestatie (CycloneDX), keyless, door de bouwidentiteit                            | toegelaten, ook bij een echte herstart van de API                                      |
| Image zonder attestatie                                                                 | geweigerd: "no valid bundles exist in registry"                                        |
| Attestatie van een andere identiteit uit dezelfde realm                                 | geweigerd: "no matching CertificateIdentity"                                           |
| Attestatie met een gewone sleutel                                                       | geweigerd: "threshold not met for verified signed timestamps"                          |
| Na 10 minuten (het certificaat van Fulcio verlopen)                                     | toegelaten: het tijdstempel van de TSA bewijst dat er binnen de geldigheid is getekend |
| Fulcio en TSA uitgezet                                                                  | toegelaten: ze zijn alleen nodig bij het ondertekenen                                  |
| Controller mag alleen naar DNS, API-server en registry (NetworkPolicy)                  | uitkomsten gelijk                                                                      |
| Keycloak en postgres op hun vaste digest; postgres op een tag; onbekend image (proef 1) | toegelaten (`static: pass`); geweigerd ("must be an image digest"); geweigerd          |
| Controller uit (0 replica's, proef 1)                                                   | alles geweigerd (`failurePolicy: Fail`)                                                |

Verder [F]:

- `cosign verify` met `--trusted-root`, `--certificate-identity`, `--certificate-oidc-issuer`,
  `--use-signed-timestamps`, `--insecure-ignore-sct` en `--insecure-ignore-tlog` laat de
  bouwidentiteit toe en weigert een andere: "expected SAN value "iemand@anders.test", got
  "bouw@uitvoeringsplatform.test"".
- Voor attestaties zoekt de policy-controller het image bij de eigen registry ervan, dus bij
  `localhost:5001`, ook als er een andere bron voor de handtekening is opgegeven. In de proef zette
  een tweede container in de pod van de controller (socat, `alpine/socat` op digest) die poort door
  naar de registry. De bibliotheek gebruikt voor `localhost` vanzelf http.
- Geheugen: policy-controller met de doorgeefcontainer 59 MiB, Fulcio 15 MiB, TSA 10 MiB.
- De chart van de policy-controller haalt Pod Security `restricted` niet (geen `runAsNonRoot`,
  geen seccomp-profiel). Hij heeft ook Helm-hooks met `cgr.dev/chainguard/kubectl:latest-dev` (een
  tag, geen digest).
- Een image op alleen een tag laat de controller de digest op internet opzoeken. Zonder internet
  wacht hij 10 seconden en weigert dan.

## Opties

### Optie A: policy-controller, keyless met een eigen Fulcio en TSA, controle op de SBOM-attestatie

- Voor: het nieuwe formaat. Geen deprecated optie van cosign, en de richting van Sigstore. [F]
- Voor: de handtekening hoort bij een identiteit (de bouwidentiteit in Keycloak), niet bij een
  sleutelbestand. Lokaal werkt het zoals bij echte hosting; in CI kan GitHub Actions een tweede
  uitgever in Fulcio worden. [A]
- Voor: niets naar buiten en geen openbare transparantielog. Na het ondertekenen zijn Fulcio en
  de TSA niet meer nodig. [F]
- Voor: de controle eist ook een SBOM per image. [F]
- Tegen: twee diensten erbij (Fulcio en TSA), met een CA en een sleutel die beheerd moeten worden.
  [F]
- Tegen: het cluster controleert de attestatie, niet de handtekening zelf. Zolang de
  policy-controller gewone handtekeningen in het nieuwe formaat niet aankan. [F]
- Tegen: lokaal een doorgeefcontainer in de pod van de controller, voor `localhost:5001`. [F]
- Tegen: de laatste release van de policy-controller is van maart 2026. [F]

### Optie B: policy-controller, een sleutel per cluster, handtekening in het oude formaat

- Voor: weinig nieuw: alleen de controller. De sleutel per cluster blijft. [F]
- Tegen: het oude formaat is deprecated in cosign, en met een sleutel kan de policy-controller het
  nieuwe formaat ook op `main` niet. [F]
- Tegen: het IP-adres van de registry in de policy. In v0.15.1 gaat een registry op naam altijd
  over https; `insecure-registries` staat alleen op `main`. [F]

### Optie C: Kyverno

- Voor: breed inzetbaar voor andere regels. [F]
- Tegen: `ClusterPolicy` kan alleen het oude formaat, op een API die verdwijnt.
  `ImageValidatingPolicy` vraagt een registry onder één naam, in en buiten het cluster. Vier
  controllers, ongeveer drie keer zoveel geheugen. [F]
- Niet getoetst: `ImageValidatingPolicy` met een eigen Fulcio en TSA (veld `trustedRoot`). [A]

### Optie D: keyless met de openbare Sigstore

- Voor: geen eigen Fulcio of TSA. [F]
- Tegen: het cluster en het ondertekenen hebben internet nodig (Fulcio, Rekor, TUF). [F]
- Tegen: in de openbare transparantielog staat welke identiteit welk image ondertekende. [Q]
  Acceptabel voor een platform voor gemeenten? Er staan geen persoonsgegevens in, maar wel wie
  wat bouwt.

### Optie E: nog niet afdwingen

- Voor: geen nieuwe dependency. [F]
- Tegen: punt B blijft open; alleen het script controleert. [F]

## Besluit

Optie A. [P]

- **Ondertekenen**:
  - Fulcio en de TSA draaien naast het cluster op 127.0.0.1, uit een compose-bestand zoals de
    registry, zodat Dependabot de images bijhoudt.
  - Per cluster maakt `cluster:op` een CA voor Fulcio en een sleutel met keten voor de TSA, in de
    map met sleutels en certificaten, zoals nu de cosign-sleutel. Geen CA of sleutel in het
    geheugen.
  - Https met de CA van het cluster. [P] In de proef was het http.
  - De realm `bouw` en de client `sigstore` met service-account. Het client-secret is per cluster
    een wegwerpsecret, zoals de andere.
  - `cluster:op` haalt een token en maakt de SBOM-attestatie keyless; de handtekening ook, voor
    `cosign verify`. De cosign-sleutel per cluster vervalt.
- **Controle vóór de uitrol**: `cosign verify` in `cluster:op` blijft, met de bouwidentiteit en
  `trusted_root.json`.
- **Installatie van de controller**:
  - De manifests van policy-controller v0.15.1 (image op digest) als vaste bestanden in `infra/`,
    gemaakt uit chart 0.10.8 zonder de Helm-hooks en aangevuld tot Pod Security `restricted`.
  - Namespace `cosign-system` met Pod Security `restricted`, en een NetworkPolicy die alleen DNS,
    de API-server en de registry toelaat.
  - Lokaal een doorgeefcontainer voor `localhost:5001`.
  - Een eigen Flux-Kustomization; die van het platform hangt ervan af (`dependsOn`), zodat er nooit
    een pod start zonder controle. De `TrustRoot` maakt `cluster:op`.
- **Beleid**:
  - Elk eigen image (API, BFF, werkplek) moet een CycloneDX-attestatie hebben van de
    bouwidentiteit, met een tijdstempel van onze TSA.
  - Keycloak en postgres alleen op hun digest uit de manifests (`static: pass`).
  - Al het andere wordt geweigerd (`no-match-policy: deny`).
  - Alleen in de namespace `uitvoeringsplatform` (label `policy.sigstore.dev/include`).
    `kube-system`, `flux-system` en `cosign-system` vallen erbuiten: daar draait wat er al is
    voordat de controller start. [A]
- **Als de controller uitvalt**: dicht (`failurePolicy: Fail`): er start dan geen nieuwe pod in
  `uitvoeringsplatform`.
- **Controle**: `controleer-afscherming.sh` (CI-job `cluster`) toetst met
  `kubectl run --dry-run=server`. Het eigen image wordt toegelaten. Geweigerd worden:
  - zonder attestatie;
  - een andere identiteit;
  - een gewone sleutel;
  - een onbekend image;
  - postgres op een andere digest.

## Bij productie

- De registry heeft daar één naam en https; de doorgeefcontainer vervalt. [A]
- Fulcio en de TSA krijgen een CA en een sleutel in een HSM of KMS (`--ca kmsca`,
  `--timestamp-signer kms`), en minstens twee replica's, net als de policy-controller. Valt die uit,
  dan start er geen nieuwe pod. [A]
- In CI kan GitHub Actions een tweede uitgever in Fulcio worden. Welke identiteiten mogen
  ondertekenen, is dan een beleidskeuze per omgeving. [Q]
- Transparantie: een eigen Rekor v2 (`rekor-tiles`) kan er later bij, als ondertekenen
  controleerbaar moet zijn voor anderen. [P]

## Aanvulling (2026-10-20, uitvoering deel 1: ondertekenen)

- [F] **http op 127.0.0.1** tussen cosign en Fulcio en de TSA, in plaats van https met de CA van
  het cluster. Volgens de Go-documentatie (`crypto/x509`) werkt `SSL_CERT_FILE` op "Unix systems
  other than macOS". cosign op de Mac vertrouwt dan alleen de sleutelhanger, en de CA verschilt per
  cluster. Fulcio en de TSA luisteren alleen op 127.0.0.1, dus het token verlaat de machine niet.
  Fulcio haalt de sleutels van Keycloak wel via https (in een Linux-container werkt
  `SSL_CERT_FILE`). [A] Lokaal voldoende; bij productie https (zie hierboven).
- [F] **Fulcio bereikt Keycloak via een doorgeefcontainer** (socat) in zijn eigen netwerk. De
  uitgever in het token blijft `https://keycloak.localhost:8443/realms/bouw`.
  - `host-gateway` (de proef) werkt op Docker Desktop, maar niet op Linux: kind zet de poort
    alleen op 127.0.0.1 open.
  - Naar 127.0.0.1 doorzetten kan niet: Fulcio v1.9.0 weigert een uitgever op een
    loopback-adres ("connection to loopback IP 127.0.0.1 is not allowed").
  - Daarom heet de Fulcio-container zelf `keycloak.localhost`. Docker zet die naam met het eigen
    adres van de container in `/etc/hosts`, en de doorgeefcontainer zet poort 8443 daar door naar
    de NodePort van Keycloak op het Docker-netwerk `kind`.
- [F] **Flux in twee delen**: eerst het fundament met Keycloak, dan ondertekenen, dan de apps
  (aanvulling op ADR-0021).
- [F] **De realm `bouw`** maakt `cluster:op` via de beheer-API, niet in de realm-export: alleen
  het cluster heeft hem nodig, compose en de omgevingstest blijven gelijk. API en BFF accepteren
  alleen tokens uit de realms in `GEMEENTEN`.
- [F] **Per cluster in de map van het script**: een CA voor Fulcio met een versleutelde sleutel
  (`--ca fileca`), en een sleutel met keten voor de TSA (`--timestamp-signer file`; de sleutel van
  de root gooit het script meteen weg). Fulcio en de TSA draaien als de eigenaar van die map.

## Aanvulling (2026-10-20, uitvoering deel 2: afdwingen)

- [F] **Flux in vier delen**, in deze volgorde: `beleid` (de controller), `beleid-regels`
  (`TrustRoot` en de ClusterImagePolicies), `basis` en, na het ondertekenen, de apps.
  - De regels staan apart, omdat de webhook van de controller ze pas kan controleren als hij
    draait.
  - De namespace `uitvoeringsplatform` heeft het label `policy.sigstore.dev/include`, dus ook
    postgres en Keycloak worden gecontroleerd, op hun digest.
- [F] **De vertrouwde gegevens en de digests van Keycloak en postgres** zet `cluster:op` in een
  ConfigMap (`beleid-waarden`), en Flux vult ze in (`postBuild`). De digests komen uit de
  manifests in `infra/k8s/base/basis`, dus een update van Dependabot gaat vanzelf mee.
- [F] **De manifests** maakt `scripts/cluster/maak-policy-controller.sh` uit chart 0.10.8: de
  chart op checksum, helm in een container op digest, zonder de Helm-hooks. Wat dit platform
  anders wil, staat als patch in `infra/k8s/base/beleid/kustomization.yaml`:
  - Pod Security `restricted`;
  - geen service links;
  - `no-match-policy: deny`;
  - de namespace bij de PodDisruptionBudget. Die laat de chart weg, en Helm vult hem bij het
    installeren in.
- [F] **De doorgeefcontainer** in de pod van de controller zet `localhost:5001` door naar
  `uitvoeringsplatform-registry:5000`: pods vinden de registry op naam, via CoreDNS en de DNS van
  Docker. Een NetworkPolicy laat de controller alleen naar DNS en naar het Docker-netwerk `kind`
  (de API-server en de registry).
- [F] **Een webhook die niet binnen 10 seconden antwoordt**, blokkeert de uitrol: de controller
  faalt dicht. Bij een zwaar belaste Mac (load average 25, swap 5,8 GB) mislukte zo de dry-run
  van Flux voor de BFF. Flux probeerde het pas na 10 minuten opnieuw. Daarom hebben alle
  Kustomizations `retryInterval: 30s`.
- [F] **Trivy** (job `kwetsbaarheden`) scant de bestanden zoals ze in de repository staan. Daarom
  zet `maak-policy-controller.sh` al bij het renderen de securityContext op podniveau (KSV-0118),
  en haalt het het leesrecht op secrets weg (KSV-0041). Dat recht is alleen voor pull secrets, en
  die gebruikt het platform niet; zo staat het ook in de chart.
- [F] **Eerste uitzondering op de regel uit ADR-0022** ("faalt op HIGH of CRITICAL"), met akkoord
  van 2026-10-20: KSV-0114 (CRITICAL) voor `infra/k8s/base/beleid/policy-controller.yaml`, in
  `.trivyignore.yaml`. De controller houdt het certificaat van zijn eigen webhooks bij en moet die
  configuraties kunnen bijwerken. Het recht geldt alleen voor zijn eigen drie webhooks
  (`resourceNames`). Afgevallen: de webhooks zelf beheren met een eigen CA, omdat dat flink
  afwijkt van de chart.
- [F] **De controle op service links** (LES-0004) rendert nu elke overlay met `kubectl
kustomize`. De Deployment van de controller krijgt `enableServiceLinks: false` via een patch,
  en de ruwe bestanden lieten dat niet zien. Zonder de patch faalt de controle (geprobeerd).

## Aanvulling (2026-11-12, uitvoering na het portaal, de objectopslag en Mailpit)

Het beleid dekt meer dan de opsomming in het besluit (#157, punt 3):

- [F] **Eigen images**: de regel geldt voor een glob, `localhost:5001/uitvoeringsplatform/*`
  (`infra/k8s/overlays/lokaal/beleid-regels/regels.yaml`). Daarmee valt ook het image van het
  portaal (ADR-0026) eronder. De kennisgever draait op het image van de API (ADR-0031).
- [F] **Images van anderen op hun digest** (`static: pass`): naast Keycloak en postgres ook de
  objectopslag SeaweedFS (ADR-0030) en Mailpit (ADR-0031). `cluster:op` leest die digests uit
  `infra/k8s/base/basis` en zet ze in de ConfigMap `beleid-waarden`.
- [F] **De handtekening van SeaweedFS** controleert `cluster:op` vóór de uitrol met `cosign verify`
  tegen de publieke Sigstore: de release-workflow van `seaweedfs/seaweedfs` op de tag uit het
  manifest, met de uitgever van GitHub Actions. Klopt die niet, dan rolt het script niet uit. Dat is
  een verbinding naar buiten, alleen bij die controle; voor het eigen ondertekenen blijft gelden
  "niets naar buiten". ADR-0030 besloot dit (punt 4 bij "Uitkomst van de proef": "de handtekening
  controleert het script dat het image binnenhaalt").
- [Q] ADR-0030 zegt niets over CI. De job `cluster` (`scripts/ci/cluster.sh`) draait `cluster:op`,
  dus ook CI doet deze controle tegen de publieke Sigstore. Is dat zo bedoeld? _Beantwoord in de
  aanvulling van 2026-11-13._

## Aanvulling (2026-11-13, de handtekening van SeaweedFS bij een nieuw image)

Antwoord op de [Q] van 2026-11-12 (#157, punt 3). Besluit van de eigenaar (Matthijs, 2026-11-13):

- [F] **Ja, de controle tegen de publieke Sigstore blijft, bewust.** Er gaan geen gegevens van ons
  naar buiten, alleen de naam van het image. Maar ze hoort bij het moment dat het image verandert,
  niet bij elke opbouw van het cluster.
- [F] **Waar**: in de workflow `images-van-anderen` (ADR-0022, aanvulling 2026-11-12), in de job
  `scan`, op een pull request die een image van anderen raakt, en met de hand. Een Dependabot-bump
  van SeaweedFS met een handtekening die niet klopt, wordt daar rood. Niet in de dagelijkse run: de
  digest ligt vast, en een storing bij Sigstore hoort het dagelijkse issue niet tegen te houden.
- [F] **Hoe**: `scripts/ci/images-van-anderen-handtekening.sh`. Het leest het image uit
  `infra/k8s/base/basis` (dezelfde lijst als de scan) en draait `cosign verify` met precies de
  identiteit van de release-workflow van `seaweedfs/seaweedfs` op de tag uit het manifest, en de
  uitgever van GitHub Actions. Geen regexp. Een image zonder tag of digest, met `latest` of met
  vreemde tekens in de tag weigert het zonder cosign. cosign v3.1.3 komt uit
  `scripts/ci/cluster-tools.sh` (`cluster-tools.sh MAP cosign`), met dezelfde checksum; geen nieuw
  gereedschap of nieuwe action. Een storing bij Sigstore telt als niet bevestigd: dan geen groen.
- [F] **`cluster:op` vertrouwt de digest.** Het controleert de handtekening niet meer standaard, ook
  niet in de job `cluster`. De policy-controller laat het image toe op die digest, zoals postgres,
  Keycloak en Mailpit. Wie het toch bij de opbouw wil: `CONTROLEER_SEAWEEDFS=ja pnpm cluster:op`
  (een verbinding naar buiten). Daarmee geldt "niets naar buiten" weer voor de hele opbouw.
- [F] **Getoetst** in `pnpm controle`: `scripts/ci/test-images-van-anderen-handtekening.sh` (een
  nep-cosign; een andere repository, workflow, tag, branch, uitgever of digest, en een storing,
  worden geweigerd; LES-0007) en `scripts/ci/test-cluster-op.sh` (standaard geen `cosign verify` in
  `op.sh`; met de vlag stopt een weigering de uitrol). Of de workflow zelf werkt, toetst alleen
  GitHub.
- [A] De ruil: een image dat buiten een pull request om in `base/basis` komt (een push rechtstreeks
  op `main`), krijgt geen controle van de handtekening. Dat verwachten we niet: wijzigingen op `main`
  lopen via een pull request met verplichte checks.

## Gevolgen

- Positief: punt B dicht. Wie met kubectl een image zonder attestatie van de bouwidentiteit in
  `uitvoeringsplatform` zet, krijgt een weigering van het cluster zelf.
- Positief: lokaal en productie gebruiken hetzelfde model: keyless, het nieuwe formaat, de
  identiteit uit een eigen uitgever.
- Positief: images van anderen alleen op de digest uit de repository.
- Negatief: drie nieuwe onderdelen (policy-controller, Fulcio, TSA), en een webhook die bij uitval
  nieuwe pods tegenhoudt.
- Negatief: de manifests van de controller staan vast in de repository. Dependabot kent ze niet;
  bijwerken met de hand, samen met de chart. [F]
- Negatief: `cluster:op` duurt langer: Fulcio en de TSA starten, de controller wordt
  uitgerold. [A] Ongeveer een minuut, te meten tegen de doeltijd van 15 minuten.
- Omkeerbaarheid: middel. Terug naar de sleutel per cluster (optie B) raakt het ondertekenen en de
  policies; de controller en de controles blijven. Zonder afdwingen: de manifests en het label
  weghalen.

## Bronnen

- Sigstore policy-controller, releases en code (opgevraagd 2026-10-19):
  https://github.com/sigstore/policy-controller/releases; `pkg/webhook/validator.go` en
  `config/config-policy-controller.yaml`. Documentatie:
  https://docs.sigstore.dev/policy-controller/overview
- Helm-chart `policy-controller` 0.10.8 (2026-09-14): https://github.com/sigstore/helm-charts
- Fulcio v1.9.0: https://github.com/sigstore/fulcio/releases; `cmd/app/serve.go` en
  `config/identity/config.yaml` (opgevraagd 2026-10-19)
- Timestamp Authority v2.1.5: https://github.com/sigstore/timestamp-authority/releases;
  `cmd/timestamp-server/app/root.go` (opgevraagd 2026-10-19)
- Kyverno v1.19.1 en v1.19.2-rc3 (opgevraagd 2026-10-19):
  https://github.com/kyverno/kyverno/releases; issue #17363:
  https://github.com/kyverno/kyverno/issues/17363
- cosign v3.1.3: https://github.com/sigstore/cosign/releases/tag/v3.1.3; `pkg/cosign/verify.go`
  (`GetBundles`) en `pkg/oci/remote/referrers.go`
