# ADR-0021: Lokaal cluster en GitOps: kind, Kustomize en Flux vanaf een OCI-artefact

- Status: voorgesteld
- Datum: 2026-10-17
- Beslisser: Matthijs (akkoord op het plan voor week 4 en de beslispunten 1 t/m 7, 2026-10-17)

## Context

Week 4 van het PoC-plan: een lokaal Kubernetes-cluster via een script, Kustomize-manifests en
Flux, uitrol vanuit de repository, back-up en herstel van één gemeentedatabase, en de omgeving
weggooien en opnieuw opbouwen binnen een afgesproken tijd. ADR-0005 legt al vast: Kustomize en
Flux voor wat er in het cluster draait, secrets nooit leesbaar in de repo, OpenTofu pas bij echte
hosting, en Claude Code krijgt nooit apply-rechten buiten de lokale omgeving (CLAUDE.md). [F]

Het dreigingsmodel (`docs/dreigingsmodel/werkvoorraad.md`) zet M3 (securityheaders) en M5 (TLS)
op week 4. [F]

Feiten over de tools (opgevraagd 2026-10-17 via de GitHub-releases):
- kind v0.33.0 (2026-08-26, Apache-2.0) draait standaard Kubernetes 1.37.0 in Docker; sinds
  v0.24.0 ondersteunt de standaard-CNI kindnet NetworkPolicies via kube-network-policies. [F]
  (https://github.com/kubernetes-sigs/kind/releases/tag/v0.33.0, …/tag/v0.24.0)
- k3d v5.9.0 (2026-06-02) draait k3s in Docker, met Traefik en een eigen loadbalancer. [F]
- Flux v2.9.6 (2026-10-01, Apache-2.0, CNCF). Flux kan synchroniseren vanaf een Git-repository
  of vanaf een OCI-artefact in een registry (`flux push artifact`, `OCIRepository`). [F]
  (https://github.com/fluxcd/flux2/releases/tag/v2.9.6)

## Opties

### Cluster
- **kind**: standaard Kubernetes, gangbaar in CI, NetworkPolicies met de standaard-CNI. Tegen:
  geen ingebouwde ingress of loadbalancer; poorten via `extraPortMappings`. [F]
- **k3d**: lichter, met ingress en loadbalancer erbij. Tegen: k3s wijkt op details af van
  standaard Kubernetes; Traefik is een extra onderdeel dat we niet nodig hebben. [A]

### Bron voor Flux
- **Variant 1, alles lokaal**: het script pusht `infra/k8s/` uit de repository als OCI-artefact
  naar een lokale registry naast kind; Flux synchroniseert daarvandaan. Geen externe accounts of
  credentials; niets gaat naar buiten. Tegen: het cluster volgt de werkkopie, niet `main` op
  GitHub. [P]
- **Variant 2, zoals bij echte hosting**: Flux synchroniseert `main` vanaf GitHub met een
  read-only deploy key; images uit GHCR. Tegen: accounts, een pull secret, en een cluster dat van
  GitHub afhangt (ADR-0008). [P]

### Secrets
- **Wegwerpsecrets** die het script per cluster aanmaakt, net als de omgevingstest. Nooit in git.
- **SOPS met age** in git (ADR-0005). Nodig bij een gedeelde, blijvende omgeving; voor een lokaal
  wegwerpcluster alleen extra sleutelbeheer. [A]

### Postgres
- **Gewone StatefulSet** met de bestaande init (een database en app-rol per gemeente, ADR-0012);
  back-up en herstel met `pg_dump` en `pg_restore`. [P]
- **CloudNativePG-operator**: back-up en herstel naar een tijdstip ingebouwd. Tegen: een operator
  en CRD's erbij, en meer om te leren dan de PoC nodig heeft. [A]

### Werkplek en TLS
- De werkplek in een nginx-container (unprivileged): serveert de build, zet `/auth` en `/api`
  door naar de BFF zoals de Vite-devserver nu doet, en zet de securityheaders (M3). Alternatief:
  de BFF serveert de build; dat vraagt een extra pakket of code in de BFF. [P]
- TLS aan de rand (nginx) en naar Postgres, met certificaten die het script per cluster aanmaakt.
  Binnen het cluster geen TLS tussen pods; NetworkPolicies beperken wie met wie praat. Een
  service mesh of cert-manager pas na de PoC (M5). [P]

## Besluit

- **kind** v0.33.0 met Kubernetes 1.37 (node-image op digest), met een lokale registry ernaast.
- **Kustomize**: `infra/k8s/base/` en een overlay `infra/k8s/overlays/lokaal/`. De realm-exports
  verhuizen naar `infra/keycloak/realms/`, gedeeld door compose en Kustomize.
- **Flux** v2.9.6, **variant 1**: synchronisatie vanaf een OCI-artefact van `infra/k8s/` in de
  lokale registry. Variant 2 bij echte hosting.
- **Secrets**: wegwerpsecrets, door het script per cluster aangemaakt; nooit in git. SOPS volgens
  ADR-0005 bij een blijvende omgeving.
- **Postgres**: StatefulSet met de bestaande gemeentedatabases en app-rollen; back-up en herstel
  met `pg_dump` en `pg_restore`, geoefend met een script.
- **Werkplek**: nginx-unprivileged met de build, de proxy naar de BFF en de securityheaders (M3).
- **TLS** aan de rand en naar Postgres; NetworkPolicies die standaard alles weigeren en alleen de
  nodige verbindingen toestaan (M5, deels).
- **Keycloak-issuer**: één hostnaam die binnen en buiten het cluster naar Keycloak wijst (een
  rewrite in CoreDNS), zodat de API de issuer en de sleutels op dezelfde URL vindt. Lukt dat niet,
  dan een aparte interne URL voor de sleutels in de API, met een aanvulling op dit ADR. [P]
- **Doeltijd**: opnieuw opbouwen in hoogstens 15 minuten, van een leeg cluster tot alle pods
  gezond en de rooktest groen; images uit de cache tellen mee, tools installeren niet. [P]
- **Scripts**: `pnpm cluster:op` en `pnpm cluster:af`. Alleen naar het lokale kind-cluster; nooit
  `kubectl apply` of `flux` naar iets anders (CLAUDE.md). Het script controleert de kubecontext.
- Tools lokaal: kind, Flux-CLI en cosign (ADR-0022), met de versies hierboven; installeren met
  Homebrew of een release-binary met checksum.

## Gevolgen

- Positief: de hele omgeving staat in de repository en is zonder externe accounts op te bouwen
  en weg te gooien; de doeltijd maakt "reproduceerbaar" meetbaar.
- Positief: NetworkPolicies en securityheaders dichten M3 en een deel van M5.
- Negatief: drie tools erbij op de machine van de ontwikkelaar; Docker heeft waarschijnlijk 6 tot
  8 GB geheugen nodig. [A]
- Negatief: variant 1 bewijst GitOps vanaf de repository, niet vanaf een gedeelde Git-server.
- Negatief: geen TLS tussen pods; geen afdwinging van handtekeningen in het cluster (na week 4).
- [Q] Of de PoC de Haven-standaard (B-005) haalt, is hiermee nog niet getoetst.
- Omkeerbaarheid: hoog. Manifests zijn standaard Kubernetes; kind is te vervangen door elk ander
  cluster, Flux-variant 2 is een andere bron in dezelfde Kustomization.
