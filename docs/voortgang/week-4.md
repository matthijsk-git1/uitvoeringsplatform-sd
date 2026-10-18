# Stand week 4: lokaal cluster, supply chain en herstel

Stand 2026-10-18, ten opzichte van het PoC-plan (week 4). Gemerged: PR #55 (ADR-0021, ADR-0022)
en #56 t/m #65.

**Klaar als:** de omgeving is met één commando van niets op te bouwen en weg te gooien, binnen
de afgesproken tijd, met gescande, ondertekende images en een geoefend herstel. Dat klopt:
`pnpm cluster:op` doet dat in 4 tot 11 minuten (doeltijd 15), en de CI-job `cluster` bewijst het
bij elke PR opnieuw.

| Punt uit het plan | Stand |
| --- | --- |
| Lokaal Kubernetes-cluster via een script | Klaar. kind met Kubernetes 1.37 en een lokale registry; `pnpm cluster:op` en `pnpm cluster:af` (ADR-0021) |
| Kustomize-manifests en Flux, uitrol vanuit de repository | Klaar. `infra/k8s/` (base en overlay `lokaal`); Flux synchroniseert vanaf een OCI-artefact van `infra/` in de lokale registry (variant 1) |
| Containerscan, SBOM en ondertekenen, ook in de pipeline | Klaar. Distroless en nginx zonder root; Trivy en een CycloneDX-SBOM per image in de job `images` en in `cluster:op`; cosign met een sleutel per cluster, `verify` vóór de uitrol (ADR-0022). In CI wordt niet ondertekend: dat komt zonder sleutel bij echte hosting |
| Back-up en herstel van één gemeentedatabase | Klaar. `pnpm cluster:back-up`, `cluster:herstel` en `cluster:oefen-herstel`; de oefening draait in de job `cluster` |
| Weggooien en opnieuw opbouwen binnen een afgesproken tijd | Klaar. Doeltijd 15 minuten; gemeten 5m42s tot 10m57s op de Mac en 4m7s tot 4m59s in CI |
| Securityheaders en TLS uit het dreigingsmodel (M3, M5) | M3 klaar, en sinds #65 ook in de browser getest (LES-0006). M5 deels: TLS aan de rand en naar postgres, niet tussen BFF en API |

## In cijfers

- 7 CI-jobs, waarvan 2 nieuw: `images` (bouwen, SBOM, scan) en `cluster` (opbouwen, rooktest,
  hersteloefening, weggooien).
- Het cluster gebruikt ongeveer 2,2 GiB geheugen in Docker; Keycloak daarvan ongeveer 700 MiB.
- ADR-0021 en ADR-0022 zijn nieuw en hebben een aanvulling met wat gemeten is. LES-0004 t/m
  LES-0006 zijn nieuw (voorstel), elk met een controle of test als borging.

## Wat bewezen is

- [F] Het cluster komt reproduceerbaar op van niets, op de Mac en in CI, met een rooktest die via
  de werkplek en Keycloak inlogt en de werkvoorraad via BFF en API ophaalt.
- [F] Elke pod draait als niet-root met een alleen-lezen root-bestandssysteem; de namespace
  dwingt Pod Security `restricted` af.
- [F] API en migratie praten met TLS met postgres en controleren het certificaat
  (`verify-full`): ze werken in het cluster.
- [F] Een image met een handtekening van een andere sleutel komt niet door `cosign verify`
  (handmatig getest).
- [F] De werkplek werkt onder zijn CSP in Chromium; elke schending laat de browsertests falen.
- [F] Herstel brengt de meldingen van één gemeente terug, met de grants, zonder de andere te
  raken.

## Wat niet bewezen is

- De specificaties draaien tegen compose (job `omgeving`), niet tegen het cluster. In het cluster
  draait alleen de rooktest.
- De NetworkPolicies zijn één keer met de hand getest, vóór de overstap naar https (werkplek kan
  niet bij postgres, API of internet); er is geen automatische test.
- Dat postgres een verbinding zonder TLS weigert: zo ingesteld (`hostssl` in `pg_hba.conf`),
  niet getest.
- Het cluster dwingt handtekeningen niet af; dat doet alleen het script vóór de uitrol (policy as
  code na week 4).
- GitOps vanaf een gedeelde Git-server (variant 2), TLS tussen BFF en API, en Keycloak in
  productiemodus met eigen opslag.
- [Q] Of de PoC de Haven-standaard (B-005) haalt.
- [Q] Herstel zet ook de audittrail terug naar de stand van de back-up (M6).
- Alleen getest op één Mac (Intel, 8 GB) en de Linux-runner van GitHub.

## Kanttekeningen

- Twee fouten zaten in het script zelf en kwamen pas in de praktijk boven: een race tussen
  "gezond" en "bereikbaar" (rood op `main`, groen op de PR) en een retry zonder grens per poging
  die 75 minuten bleef hangen (LES-0005). De controle op `--max-time` vond daarna nog vijf
  dezelfde gevallen in bestaande scripts.
- Op de Mac zijn twee stappen met beheerrechten nog nodig: een regel in `/etc/hosts` voor tests
  met Node tegen het cluster, en kubectl 1.37 voor die van Docker Desktop (die is 1.34).
- Elk nieuw cluster haalt Keycloak, postgres en Flux opnieuw van internet.
- Het tempo blijft hoog: elf PR's in twee dagen. De reviewtijd blijft het grootste
  risico uit het plan.

## Open

- [P] Maak `cluster` een verplichte check voor `infra/` en `scripts/cluster/` (LES-0003).
- LES-0004 t/m LES-0006 beoordelen (status `voorstel`).
- Dependabot-PR's #57 (Node 26) en #58 (nginx mainline) sluiten; #61 houdt ze voortaan tegen.
- Uit het dreigingsmodel: het cluster zelf met STRIDE doorlopen; M5 voor BFF-API; M6 en M7 na de
  PoC.
