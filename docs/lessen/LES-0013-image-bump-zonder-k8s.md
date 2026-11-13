# LES-0013: Image-bump van Dependabot in compose, niet in het cluster

- Context: ontwikkelomgeving, CI en lokaal cluster
- Categorie: afhankelijkheid
- Herhaling van: nee (verwant aan LES-0003: een Dependabot-PR is niet vanzelf compleet)
- Status: goedgekeurd

## Wat ging er mis

Dependabot hoogde drie images op in `infra/compose/docker-compose.yml`, maar niet in `infra/k8s/`:
#169 (SeaweedFS 4.48 naar 4.50), #162 (Mailpit v1.31.6 naar v1.32.0) en #114 (Keycloak 26.8.1, een
nieuwe digest). Hetzelfde image staat ook in `infra/k8s/base/basis/`. De PR's bleven rood tot iemand
`infra/k8s/` met de hand bijwerkte.

## Hoe ontdekt

Door de controle `scripts/ci/controleer-k8s-images.mjs` in `pnpm controle` (job `controles`). Die eist
dat tag plus digest in `infra/k8s/` gelijk zijn aan compose. Hij faalde terecht.

## Oorzaak

- [F] `.github/dependabot.yml` kent `infra/k8s/` niet. Er staan alleen `docker-compose` voor
  `/infra/compose`, `/infra/kind/*` en de CI-images, en `docker` voor `/infra/images`.
- [F] Dependabot kan wel images in Kubernetes-manifests bijwerken, met het ecosystem `docker`: "Dependabot
  can update Docker image tags in Kubernetes manifests. Add an entry to the Docker `package-ecosystem`
  element of your `dependabot.yml` file for each directory containing a Kubernetes manifest which
  references Docker image tags." Bron:
  https://docs.github.com/en/code-security/reference/supply-chain-security/supported-ecosystems-and-repositories#docker
- [F] Zonder meer maakt Dependabot per ecosystem een eigen PR. Met `multi-ecosystem-groups` worden
  "updates across multiple package ecosystems in the same group [...] combined into a single pull
  request"; elk ecosystem in de groep heeft dan `patterns` nodig. Bron:
  https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#multi-ecosystem-groups-
  en https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/configuring-multi-ecosystem-updates
- [F] `group-by: dependency-name` groepeert alleen over mappen van hetzelfde ecosystem. Compose
  (`docker-compose`) en de manifests (`docker`) vallen daar dus niet onder. Bron: dezelfde
  optiereferentie, sectie `group-by`.
- Onderliggende aanname: "een Dependabot-PR voor een image raakt elke plek waar dat image staat". Dat
  klopt alleen voor de mappen die in `dependabot.yml` staan.

## Oplossing

Deze pull request (branch `build/images-compose-en-k8s`) zet SeaweedFS 4.50 en Mailpit v1.32.0 in compose
en `infra/k8s/` tegelijk, met dezelfde string op elke plek. De eigenaar sluit #169 en #162. Keycloak
(#114) bleef buiten deze PR: de registry quay.io was vanuit de sessie niet bereikbaar.

## Les

Een image-bump van Dependabot in compose is pas af als `infra/k8s/` meegaat. De controle vangt het
verschil, maar lost het niet op: de PR blijft rood tot iemand het met de hand doet.

## Borging

- Gekozen borging: pipeline-controle, die er al is. `controleer-k8s-images.mjs` faalt bij elk verschil
  tussen compose en `infra/k8s/`, en `scripts/ci/test-controles.sh` toetst dat de controle dat ook echt
  weigert. Aan die borging verandert niets.
- [P] Voor de eigenaar, niet uitgevoerd (het raakt de werkwijze voor images uit ADR-0021 en ADR-0023):
  Dependabot ook `infra/k8s/base/basis/` laten bijwerken, in één groep met `infra/compose`. Alleen een
  extra blok `docker` voor die map helpt niet: dan komen er twee PR's, en elk faalt op de controle zolang
  de ander niet gemerged is. Het moet dus een `multi-ecosystem-group` zijn. Zie de pull request voor de
  kleinste wijziging.
- [A] Niet getoetst: dat Dependabot in de manifests `naam:tag@sha256:...` goed bijwerkt (ook twee keer in
  `keycloak.yaml`), dat het in compose en `infra/k8s/` dezelfde digest kiest, en hoe `cooldown` binnen een
  `multi-ecosystem-group` werkt. Dat blijkt pas uit de eerste PR na de wijziging; de controle blijft dan
  de vangrail.
- Vervolg (2026-11-13, na akkoord van de eigenaar op het doel): het voorstel hierboven is uitgevoerd.
  `dependabot.yml` werkt `/infra/compose` en `/infra/k8s/base/basis` bij in één `multi-ecosystem-group`.
  `scripts/ci/controleer-dependabot-images.mjs` (in `pnpm controle`) faalt als die koppeling weer
  wegvalt. Een gat blijft: socat in de patch van `infra/k8s/overlays/lokaal/beleid/` ziet Dependabot
  niet, dus een bump van `infra/kind/sigstore` blijft met de hand. Zie ADR-0009, aanvulling 2026-11-13.
- Waar: `scripts/ci/controleer-k8s-images.mjs`, `scripts/ci/controleer-dependabot-images.mjs`,
  `scripts/ci/test-controles.sh`.
