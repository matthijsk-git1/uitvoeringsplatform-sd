# LES-0004: Kubernetes zet BFF_PORT, omdat er een Service bff is

- Context: lokaal cluster (infra/k8s)
- Categorie: aanname-zonder-bron
- Herhaling van: nee
- Status: goedgekeurd

## Wat ging er mis

In het eerste proefcluster crashte de BFF bij de start met `ERR_SOCKET_BAD_PORT ... Received type
number (NaN)`. Buiten Kubernetes startte hetzelfde image wel.

## Hoe ontdekt

Bij de proef van de manifests in een tijdelijk kind-cluster (PR #59), in de log van de pod. Geen
test ving het.

## Oorzaak

- [F] Kubernetes zet standaard voor elke Service in de namespace omgevingsvariabelen in elke pod
  (service links): voor de Service `bff` onder andere `BFF_PORT=tcp://10.96.x.x:3001`. Bron:
  https://kubernetes.io/docs/concepts/services-networking/service/#environment-variables
- [F] De BFF leest zijn poort uit `BFF_PORT` (`apps/bff/src/main.ts`); `Number('tcp://…')` is
  `NaN`.
- Onderliggende aanname: "de omgeving van een pod bevat alleen wat in het manifest staat". Dat
  klopt niet: Kubernetes voegt zelf variabelen toe, met namen die we niet kiezen
  (`<SERVICE>_PORT`, `<SERVICE>_SERVICE_HOST`, ...). Elke variabele van ons met zo'n naam kan
  botsen, ook in de toekomst, als er een Service bijkomt.

## Oplossing

`enableServiceLinks: false` op elke pod in `infra/k8s/base/` (PR #59). Het platform vindt
diensten via DNS-namen in de ConfigMap `platform` (`API_URL`, `DB_HOST`, ...), niet via die
variabelen.

## Les

Zet service links uit op elke pod; de omgeving van een pod hoort alleen te bevatten wat in het
manifest staat.

## Borging

- Gekozen borging: pipeline-controle. `pnpm controle` faalt als een Deployment, StatefulSet, Job
  of ander object met een pod in `infra/k8s/base/` geen `enableServiceLinks: false` heeft.
  Getest: zonder die regel in `bff.yaml` faalt de controle ("Deployment bff zonder
  enableServiceLinks: false"); met de regel slaagt hij.
- Waar: `scripts/ci/controleer-k8s-pods.mjs`, aangeroepen vanuit `scripts/ci/alles.sh`.
