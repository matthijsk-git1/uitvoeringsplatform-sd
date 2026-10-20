# Review week 4: wat is bewezen en wat niet

Voorbereiding voor de review van week 4 (PoC-plan: "de review van wat bewezen is en wat niet").
Stand 2026-10-18, na PR #55 t/m #66 en deze PR. De stand zelf staat in
[week-4.md](week-4.md); hier staat per bewering het bewijs, hoe sterk dat is, en hoe je het zelf
nagaat. Daarna wat niet bewezen is en de beslispunten.

Hoe sterk een bewijs is:

- **CI**: draait automatisch bij elke PR en op `main` (een job in `.github/workflows/ci.yml`).
- **Eenmalig**: één keer gedraaid; de uitkomst staat hier of in een PR.
- **Ingesteld**: staat in de configuratie, maar geen test probeert of het werkt.

## Wat bewezen is

| # | Bewering | Bewijs | Sterkte |
| --- | --- | --- | --- |
| 1 | Het cluster komt van niets op in minder dan 15 minuten | Job `cluster`: 4m7s tot 4m59s. Lokaal (Mac, Intel, 8 GB): 4m38s tot 10m57s | CI |
| 2 | Flux rolt uit vanaf een OCI-artefact van `infra/` uit de repository | `scripts/cluster/op.sh`, `infra/flux/lokaal.yaml`; de job wacht tot de Kustomization van Flux gezond is | CI |
| 3 | Elk image is gescand (HIGH/CRITICAL) en heeft een SBOM | Job `images` en `cluster:op` (`scripts/ci/images.sh`). Op 2026-10-17 hield de scan een echte kwetsbaarheid tegen (#60) | CI |
| 4 | Alleen ondertekende images worden uitgerold; een andere sleutel wordt geweigerd | `cosign verify` vóór de uitrol in `op.sh`; `controleer-afscherming.sh` probeert ook een andere sleutel | CI (vanaf deze PR) |
| 5 | cosign stuurt niets naar buiten (geen Rekor, geen TUF) | Een signing-config zonder transparantielog en een proxy die niet bestaat, met alleen localhost erbuiten (`op.sh`). Met die proxy bleek dat cosign bij het ondertekenen TUF probeerde en werd tegengehouden | Eenmalig, en ingesteld |
| 6 | Pods draaien als niet-root, zonder extra rechten | Namespace met Pod Security `restricted`; `controleer-afscherming.sh` laat een pod met `--privileged` weigeren | CI (vanaf deze PR) |
| 7 | Root-bestandssysteem alleen-lezen, service links uit | De manifests. Trivy (job `kwetsbaarheden`) faalt zonder alleen-lezen (getest: KSV-0014, HIGH); `controleer-k8s-pods.mjs` faalt zonder `enableServiceLinks: false` | CI (configuratie), niet in het draaiende cluster |
| 8 | NetworkPolicies laten alleen de bedoelde verbindingen door | `controleer-afscherming.sh`: 13 verbindingen vanuit werkplek, BFF en API, open of dicht zoals bedoeld. Tegenproef: zonder policies zijn de dichte verbindingen open | CI (vanaf deze PR); tegenproef eenmalig |
| 9 | TLS aan de rand: werkplek en Keycloak alleen via https | De rooktest logt in via `https://localhost:5173` en `https://keycloak.localhost:8443` met de CA van het cluster | CI |
| 10 | Postgres weigert verbindingen zonder TLS; API en migratie controleren het certificaat | `controleer-afscherming.sh`: zonder TLS "no pg_hba.conf entry ... no encryption", met TLS wel. API en migratie werken met `verify-full` | CI (vanaf deze PR) |
| 11 | De werkplek werkt onder zijn CSP | Job `omgeving`: browsertests en axe onder de headers uit het nginx-template; elke schending faalt (LES-0006). De rooktest controleert dat nginx de CSP zet | CI |
| 12 | Herstel van één gemeente werkt en raakt de andere niet | `pnpm cluster:oefen-herstel` in de job `cluster` | CI |
| 13 | Geen geheimen in git; wachtwoorden niet in de CI-log | Job `geheimen` (gitleaks); geheimen worden per cluster gemaakt; `op.sh` toont in CI geen wachtwoorden | CI |
| 14 | Het cluster vraagt ongeveer 2,2 GiB geheugen | Gemeten met `docker stats` en `crictl stats`, drie keer | Eenmalig |

## Wat niet bewezen is

| # | Wat | Waarom het ertoe doet | Voorstel |
| --- | --- | --- | --- |
| A | De specificaties draaien tegen compose, niet tegen het cluster; in het cluster draait alleen de rooktest | Het gedrag van de werkplek in het cluster (TLS, nginx, NetworkPolicies) is maar voor één route getoetst | [P] De specificaties via de browser ook in de job `cluster` draaien; vraagt een regel in `/etc/hosts` op de runner |
| B | Het cluster dwingt handtekeningen niet af; alleen het script controleert ze vóór de uitrol | Wie met kubectl een ander image zet, wordt niet tegengehouden | [P] Policy as code (Kyverno of de policy-controller van Sigstore), met een ADR, na week 4 |
| C | De contextcontrole (`controleer_context`) is nooit getest met een verkeerde context | Dat is de grens "nooit naar iets buiten de lokale omgeving" (CLAUDE.md) | [P] Een test die het script met een nep-context laat weigeren |
| D | Geen TLS tussen BFF en API (M5 deels) | In één lokaal cluster met NetworkPolicies [A] voldoende; niet bij een gedeeld cluster | Bij een gedeeld cluster |
| E | GitOps vanaf een gedeelde Git-server (variant 2) | Variant 1 volgt de werkkopie, niet `main` | Bij echte hosting (ADR-0021) |
| F | Keycloak in productiemodus met eigen opslag | Na een herstart van Keycloak zijn het client-secret en de wachtwoorden weg | Na de PoC, of eerder als het cluster blijvend wordt |
| G | Herstel zet ook de audittrail terug [Q] | Auditregels van na de back-up verdwijnen (M6) | Beslissen: nu of na de PoC |
| H | De Node-runtime in distroless wordt niet gescand | Een kwetsbaarheid in Node zelf ziet Trivy niet | [A] Dependabot op de digest; eventueel een eigen controle op de Node-versie |
| I | Alleen getest op één Mac (Intel) en de Linux-runner | Op Apple Silicon (arm64) of met minder geheugen is het onbekend | Eén keer proberen op een andere machine |
| J | [Q] Haven-standaard (B-005) | Eis voor hosting bij gemeenten | Toetsen met de checks van Haven |
| K | Het cluster zelf is niet met STRIDE doorgelopen | Registry zonder TLS, sleutels en CA in een tijdelijke map, Keycloak in dev-modus | Een kort dreigingsmodel voor het cluster |

## Zelf nagaan (ongeveer 30 minuten)

Vooraf: Docker draait, `pnpm lokaal` en de omgevingstest draaien niet (poorten 5173 en 8443).

1. `pnpm cluster:op`. Let op de tijd aan het eind en de wachtwoorden van de testgebruikers.
2. Open `https://localhost:5173`. De browser waarschuwt voor het certificaat (eigen CA); ga
   door, of vertrouw de `ca.crt` die het script noemt. Log in bij Vlietdorp als fatima. Open de
   ontwikkelaarstools, tabblad Console: er hoort geen melding over Content Security Policy te
   staan.
3. `bash scripts/cluster/controleer-afscherming.sh`: TLS, NetworkPolicies, Pod Security en
   cosign.
4. `pnpm cluster:oefen-herstel`: back-up, verlies en herstel van Vlietdorp.
5. Kijk wat Flux doet:
   `kubectl --context kind-uitvoeringsplatform -n flux-system get ocirepository,kustomization`.
6. `pnpm cluster:af`.

Lees daarnaast de controles zelf: ze bewijzen alleen wat ze uitvoeren (LES-0003). De
belangrijkste: `scripts/cluster/controleer-afscherming.sh`, de rooktest onderaan
`scripts/cluster/op.sh` en `scripts/cluster/oefen-herstel.sh`.

## Over de werkwijze

- Twee keer verschilde de PR van `main`: #59 is gemerged terwijl de job `images` op de PR rood
  was (de oorzaak zat in #60, vijf minuten eerder gemerged; `main` was daarna groen), en #63 was
  groen op de PR en rood op `main` (een race, LES-0005). [P] Eis in GitHub dat een branch bij is
  met `main` voor de merge, en dat `cluster` groen is.
- Drie fouten kwamen pas in de praktijk boven, niet uit een test: de service links (LES-0004), de
  race met de retry zonder grens (LES-0005) en de CSP in de browser (LES-0006). Elk heeft nu een
  test of controle.
- Elf PR's in twee dagen, de meeste binnen een uur na openen gemerged. De reviewtijd blijft het
  grootste risico uit het plan.

## Beslispunten

1. LES-0004, LES-0005 en LES-0006 goedkeuren (nu `voorstel`)?
2. `cluster` een verplichte check maken, en een branch bij met `main` eisen voor de merge?
3. De specificaties via de browser ook tegen het cluster draaien (A)? Zo ja: in week 5?
4. Herstel en de audittrail (G, M6): nu iets mee, of na de PoC?
5. Policy as code voor handtekeningen (B): wanneer, en met welk gereedschap (vraagt een ADR)?
6. Een test voor de contextcontrole (C): nu toevoegen?

## Afgehandeld na de review (2026-10-19)

- 1: LES-0004 t/m LES-0006 goedgekeurd (#68).
- 2: `main` heeft een ruleset: pull request verplicht, alle zeven jobs verplicht en de branch bij
  met `main`. Geen force-push of verwijderen.
- 6 (C): `scripts/ci/test-contextcontrole.sh` test de contextcontrole met negen nep-kubeconfigs.
  De test vond vier soorten kubeconfig die de controle ten onrechte doorliet; opgelost
  (LES-0007).
- 3 (A): de specificaties via de browser en axe draaien ook in de job `cluster`, tegen de werkplek
  achter nginx (`pnpm cluster:specificaties`). Daarbij bleek dat de inloglimiet van de BFF (M4)
  achter nginx voor alle gebruikers samen geldt: de BFF ziet één IP-adres.
- M4 (vervolg op 3): de BFF telt achter nginx het adres dat nginx doorgeeft
  (`VERTROUWDE_PROXY_HOPS`); een vervalste `X-Forwarded-For` telt niet. Gecontroleerd in de job
  `cluster` (`controleer-inloglimiet.sh`). Open [Q]: één teller per kantooradres (LES-0008).
- 4 (G): herstel laat de audittrail alleen groeien. Auditregels van na de back-up blijven,
  afwijkende regels worden gemeld, en back-up en herstel schrijven zelf een auditregel. Een
  kapotte back-up verandert niets; `oefen-herstel.sh` controleert dat. Integriteit tegen de
  beheerrol zelf (M6) blijft na de PoC.
- 5 (B): het cluster dwingt handtekeningen af (ADR-0023). Keyless ondertekenen met een eigen
  Fulcio en TSA en de bouwidentiteit uit Keycloak (#77). De Sigstore policy-controller laat in
  `uitvoeringsplatform` alleen eigen images toe met een SBOM-attestatie van die identiteit, en
  images van anderen alleen op hun digest. `controleer-afscherming.sh` toetst zes gevallen in de
  job `cluster`.
