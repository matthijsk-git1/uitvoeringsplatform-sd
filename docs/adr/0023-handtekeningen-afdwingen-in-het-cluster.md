# ADR-0023: Handtekeningen afdwingen in het cluster: Sigstore policy-controller

- Status: voorgesteld
- Datum: 2026-10-19
- Beslisser: Matthijs

## Context

Review week 4, punt B: het cluster dwingt handtekeningen niet af. `cluster:op` controleert de
handtekening met `cosign verify` vóór Flux uitrolt (ADR-0022), maar wie daarna met kubectl een
ander image zet, wordt niet tegengehouden. [F] ADR-0022 schoof policy as code door naar na week
4, met Kyverno of de policy-controller van Sigstore als kandidaten. [F]

Wat het gereedschap in dit cluster moet kunnen (ADR-0021, ADR-0022):

- controleren met een sleutelpaar per cluster, zonder transparantielog (Rekor) en zonder TUF:
  niets naar buiten; [F]
- de handtekening halen uit de registry naast het cluster. Die is http, en heet op de Mac
  `localhost:5001`; in het cluster wijst `localhost` naar de pod zelf, dus de controller moet de
  registry op een ander adres bereiken; [F]
- draaien onder Pod Security `restricted`, met weinig geheugen (Mac met 8 GB, Docker 6 GB, het
  cluster gebruikt ongeveer 2,2 GiB); [F]
- uitgerold worden door Flux zonder helm-controller (`source-controller` en
  `kustomize-controller`). [F]

### Proef (2026-10-19, lokaal cluster)

Beide kandidaten geïnstalleerd en getoetst met `kubectl run --dry-run=server`: dat doorloopt de
admission webhooks zonder dat er een pod start. Per geval een image met een handtekening van de
sleutel van het cluster, zonder handtekening, met een andere sleutel, en een onbekend image. [F]

**Sigstore policy-controller v0.15.1** (2026-03-26, Apache-2.0), uit de Helm-chart
`policy-controller` 0.10.8 (die noemt v0.13.1; het image op digest vervangen door v0.15.1):

| Geval                                                                  | Uitkomst                                                                                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Eigen image, handtekening in het bundle-formaat (cosign v3, zoals nu)  | geweigerd: "no signatures found"                                                                                                |
| Idem, de SBOM-attestatie in het bundle-formaat controleren             | geweigerd: "when using the new bundle format, the authority must be keyless" (ook op `main`)                                    |
| Eigen image, handtekening in het oude formaat                          | toegelaten, ook bij een echte herstart van de API                                                                               |
| Geen handtekening                                                      | geweigerd: "no signatures found"                                                                                                |
| Andere sleutel (oude formaat)                                          | geweigerd: "invalid signature"                                                                                                  |
| Onbekend image (busybox)                                               | geweigerd: "no matching policies" (`no-match-policy: deny`)                                                                     |
| Keycloak en postgres op hun vaste digest                               | toegelaten (`static: pass`, patroon zonder tag; Docker Hub als `index.docker.io/library/...`)                                   |
| postgres op alleen een tag                                             | geweigerd: "must be an image digest"                                                                                            |
| Controller uit (0 replica's)                                           | alles geweigerd (`failurePolicy: Fail`)                                                                                         |
| Controller mag alleen naar DNS, API-server en registry (NetworkPolicy) | uitkomsten gelijk; alleen een image op tag wacht 10 seconden (de controller zoekt de digest op internet) en wordt dan geweigerd |

Verder [F]:

- Geheugen: 25 tot 71 MiB (één pod).
- De registry op naam (`uitvoeringsplatform-registry:5000`) gaat in v0.15.1 altijd over https en
  faalt. De instelling `insecure-registries` staat op `main` (augustus 2026), niet in een release.
  Met het IP-adres van de registry op het Docker-netwerk `kind` werkt het: de bibliotheek
  (go-containerregistry) gebruikt http voor een privé-IP-adres.
- De chart haalt Pod Security `restricted` niet (geen `runAsNonRoot`, geen seccomp-profiel), en
  heeft Helm-hooks met `cgr.dev/chainguard/kubectl:latest-dev` (een tag, geen digest).
- cosign v3.1.3 ondertekent in het oude formaat met `--new-bundle-format=false`
  `--use-signing-config=false --tlog-upload=false`, en meldt dan: "Flag --new-bundle-format has
  been deprecated, this will be the only supported format in future versions". `cosign verify`
  in `cluster:op` vindt die handtekening.

**Kyverno v1.19.1** (2026-09-10, Apache-2.0), uit `install.yaml` van de release:

- Vier controllers, samen 190 MiB.
- `ClusterPolicy` met `verifyImages`: hetzelfde beeld als de policy-controller. Het oude formaat
  wordt toegelaten, het bundle-formaat geeft "no signatures found", en een handtekening zonder of
  met een andere sleutel wordt geweigerd. Maar `kyverno.io/v1 ClusterPolicy is deprecated and
will be removed in a future release`.
- `ImageValidatingPolicy` (de opvolger): elk geval geweigerd. Hij haalt het image zelf op bij
  `localhost:5001`, ook als de handtekening op een andere plek staat: "dial tcp [::1]:5001:
  connect: connection refused".
- Een fout met precies onze combinatie (sleutel, geen transparantielog, bundle-formaat) is
  gesloten in issue #17363, maar de fix zit in geen gewone release (v1.19.2 is op 2026-10-17 een
  release candidate).

## Opties

### Optie A: policy-controller, handtekening in het oude formaat

- Voor: werkt nu binnen alle eisen hierboven; licht (één pod, minder dan 100 MiB); doet één ding;
  van Sigstore, net als cosign. [F]
- Voor: bij echte hosting met keyless ondertekenen in CI (ADR-0022) kan dezelfde controller het
  bundle-formaat wel controleren. Het oude formaat is dan alleen nodig voor het lokale cluster.
  [A]
- Tegen: het oude formaat is in cosign deprecated. cosign staat vast op v3.1.3, dus wij bepalen
  wanneer dat speelt; maar met een sleutel per cluster kan de policy-controller het
  bundle-formaat ook op `main` niet. [F]
- Tegen: het adres van de registry als IP-adres in de policy, tot er een release met
  `insecure-registries` is. [F]
- Tegen: de laatste release is van maart 2026. [F]

### Optie B: Kyverno `ClusterPolicy` met `verifyImages`, oude formaat

- Voor: werkt nu; breed inzetbaar voor andere regels. [F]
- Tegen: dezelfde beperking tot het oude formaat, op een API die Kyverno gaat verwijderen. [F]
- Tegen: vier controllers en ongeveer twee keer zoveel geheugen; meer om bij te houden. [F]

### Optie C: Kyverno `ImageValidatingPolicy`, bundle-formaat

- Voor: de richting van zowel cosign als Kyverno. [F]
- Tegen: de registry moet in en buiten het cluster dezelfde naam hebben. Dat vraagt een
  hostnaam die op de Mac en in het cluster werkt, een regel in `/etc/hosts` en een instelling in
  Docker Desktop (http), of TLS op de registry met een CA die Docker Desktop vertrouwt. [A]
- Tegen: wacht op de fix uit v1.19.2. Niet getoetst, omdat het nu niet kan. [F]

### Optie D: nog niet afdwingen

- Voor: geen nieuwe dependency; wachten op releases die het bundle-formaat met een sleutel, of
  een registry op naam, wel aankunnen. [F]
- Tegen: punt B blijft open; alleen het script controleert. [F]

## Besluit

Optie A. [P]

- **Installatie**: de manifests van policy-controller v0.15.1 (image op digest) als vaste
  bestanden in `infra/`, gemaakt uit chart 0.10.8 zonder de Helm-hooks, aangevuld tot Pod
  Security `restricted`. Namespace `cosign-system` met Pod Security `restricted` en een
  NetworkPolicy die alleen DNS, de API-server en de registry toelaat. Een eigen
  Flux-Kustomization; die van het platform hangt ervan af (`dependsOn`), zodat er nooit een pod
  start zonder controle.
- **Beleid**:
  - Elk eigen image (API, BFF, werkplek) moet een handtekening hebben van de sleutel van het
    cluster. De publieke sleutel staat in een Secret dat `cluster:op` aanmaakt.
  - Keycloak en postgres alleen op hun digest uit de manifests (`static: pass`). Dependabot
    houdt die digests al bij.
  - Al het andere wordt geweigerd (`no-match-policy: deny`).
  - Alleen in de namespace `uitvoeringsplatform` (label `policy.sigstore.dev/include`).
    `kube-system`, `flux-system` en `cosign-system` vallen erbuiten: daar draait wat er al is
    voordat de controller start. [A]
- **Als de controller uitvalt**: dicht (`failurePolicy: Fail`): er start dan geen nieuwe pod in
  `uitvoeringsplatform`.
- **Ondertekenen**: `cluster:op` ondertekent de images in het oude formaat. De SBOM-attestatie
  blijft in het bundle-formaat; die controleert het cluster niet. `cosign verify` vóór de uitrol
  blijft.
- **Registry**: de policy wijst naar het IP-adres van de registry op het netwerk `kind`; `cluster:op`
  vult dat in. Een hostnaam zodra een release `insecure-registries` heeft. [P]
- **Controle**: `controleer-afscherming.sh` (CI-job `cluster`) toetst met
  `kubectl run --dry-run=server`:
  - het eigen image wordt toegelaten;
  - zonder handtekening, met een andere sleutel, een onbekend image en postgres op een andere
    digest worden geweigerd.

## Gevolgen

- Positief: punt B dicht. Wie met kubectl een niet-ondertekend image in `uitvoeringsplatform`
  zet, krijgt een weigering van het cluster zelf, niet alleen van het script.
- Positief: images van anderen alleen op de digest uit de repository.
- Negatief: een nieuwe dependency in het cluster, en een webhook die bij uitval nieuwe pods
  tegenhoudt.
- Negatief: de manifests staan vast in de repository; Dependabot kent ze niet. Bijwerken met de
  hand, samen met de chart. [F]
- Negatief: het oude handtekeningformaat, deprecated in cosign. Bij een nieuwere cosign
  opnieuw bekijken. [Q] Gaat het eerder weg dan de policy-controller het bundle-formaat met een
  sleutel aankan, dan optie C of keyless ondertekenen.
- Negatief: `cluster:op` duurt langer (het image ophalen en de webhook starten). [A] Ongeveer een
  minuut; te meten tegen de doeltijd van 15 minuten.
- Omkeerbaarheid: hoog. De manifests en het label weghalen; het script blijft controleren. Een
  overstap naar Kyverno raakt alleen de policies en de installatie.

## Bronnen

- Sigstore policy-controller, releases en code (opgevraagd 2026-10-19):
  https://github.com/sigstore/policy-controller/releases, `pkg/webhook/validator.go` en
  `config/config-policy-controller.yaml`; documentatie: https://docs.sigstore.dev/policy-controller/overview
- Helm-chart `policy-controller` 0.10.8 (2026-09-14): https://github.com/sigstore/helm-charts
- Kyverno v1.19.1 en v1.19.2-rc3 (opgevraagd 2026-10-19): https://github.com/kyverno/kyverno/releases;
  issue #17363: https://github.com/kyverno/kyverno/issues/17363
- cosign v3.1.3: https://github.com/sigstore/cosign/releases/tag/v3.1.3
