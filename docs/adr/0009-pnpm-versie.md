# ADR-0009: pnpm-versie vastleggen op pnpm 12

- Status: besloten
- Datum: 2026-10-16
- Beslisser: Matthijs
- Herzien: 2026-10-17, `minimumReleaseAge` streng en Dependabot-cooldown 7 dagen (zie Gevolgen)
- Aanvulling: 2026-11-13, Dependabot werkt de images van anderen in compose en `infra/k8s` samen bij
  (zie onderaan)

## Context

ADR-0002 kiest een pnpm-monorepo, maar legt geen pnpm-versie vast. Lokaal en in CI kon dus
een andere pnpm draaien: CI zette `version: 10` in `pnpm/action-setup`, lokaal draaide wat
toevallig geinstalleerd was. Nu we een lockfile committen, moet de versie overal gelijk zijn.

- [F] pnpm ondersteunt volgens `SECURITY.md` 12.x zonder einddatum, en 11.x en 10.x tot
  30 april 2027. 12.x staat erin sinds commit a9bed43 (2026-09-09, "list pnpm v12 as
  supported"). Bron: https://github.com/pnpm/pnpm/blob/main/SECURITY.md
- [F] Op npm wijzen de dist-tags `latest` en `latest-12` naar 12.11.2; `next-12` wijst naar
  12.14.0 (opgevraagd op 2026-10-16 via https://registry.npmjs.org/-/package/pnpm/dist-tags).
- [F] pnpm 11 vereist Node.js 22 of nieuwer en zet standaard strengere supply-chainregels
  aan: `minimumReleaseAge` van 1440 minuten, `blockExoticSubdeps` en `strictDepBuilds`.
  Bron: releasenotes v11.0.0, https://github.com/pnpm/pnpm/releases/tag/v11.0.0
- [F] De breaking changes van pnpm 12 gaan over git-dependencies, het breken van cycli bij
  peer-resolutie, `--frozen-lockfile false`, en onbekende instellingen in
  `pnpm-workspace.yaml` (die laten het commando falen als de pnpm-versie is vastgepind).
  Bron: releasenotes v12.0.0, https://github.com/pnpm/pnpm/releases/tag/v12.0.0
- [F] `pnpm/action-setup` geeft een fout ("Multiple versions of pnpm specified") als de
  `version`-input afwijkt van `packageManager`. De vergelijking is letterlijk: `10` tegen
  `10.34.7` faalt al. Bron: `src/install-pnpm/run.ts`, gelijk op tag v6.1.0 en master.
- [F] Onze `.nvmrc` is 24 en `engines.node` is `>=22`.

## Opties

### Optie A: pnpm 10
- Voor: draaide al in CI; geen migratie.
- Tegen: ondersteuning stopt op 30 april 2027 [F]; mist de supply-chainstandaarden van 11 [F];
  `pnpm/setup` ondersteunt alleen 11 en nieuwer [F].

### Optie B: pnpm 11
- Voor: supply-chainstandaarden [F]; toegang tot `pnpm/setup` [F].
- Tegen: ondersteuning stopt op dezelfde datum als 10, 30 april 2027 [F]. Over een half jaar
  moeten we dus opnieuw upgraden.

### Optie C: pnpm 12
- Voor: de enige lijn zonder aangekondigde einddatum [F]; dezelfde supply-chainstandaarden
  als 11 [A]; de breaking changes van 12 raken ons nu niet, omdat we geen git-dependencies
  hebben en `pnpm-workspace.yaml` alleen `packages` bevat [F].
- Tegen: jongste major (12.0.0 op 2026-08-26) [F], dus minder bewezen dan 10 of 11 [A];
  `pnpm/action-setup@v6` ondersteunt pnpm 12 pas goed vanaf v6.1.0 (zie Gevolgen) [F].

## Besluit

pnpm 12, exact vastgelegd als `"packageManager": "pnpm@12.11.2"` in `package.json`. CI leest
de versie daaruit; `ci.yml` noemt geen eigen pnpm-versie.

Upgrade-afspraak [P]:
- We pinnen alleen versies met de npm-tag `latest` of `latest-<major>`, nooit `next-*`.
- Minor en patch binnen 12.x: bijwerken via een gewone PR waarin `pnpm controle` groen is.
- Nieuwe major: eerst een nieuwe ADR of een herziening van deze ADR.
- Zodra `SECURITY.md` een einddatum voor 12.x noemt, plannen we de upgrade ruim voor die datum.

## Gevolgen

- Positief: lokaal en in CI draait dezelfde pnpm. Lokaal schakelt pnpm zelf over naar de
  versie uit `packageManager`: pnpm 10.34.7 haalde 12.11.2 op in `~/Library/pnpm/.tools` [F].
- Positief: `minimumReleaseAge` van 1440 minuten weert pakketversies die jonger zijn dan
  een dag [F].
- Negatief: de zwevende tag `pnpm/action-setup@v6` wees naar commit 0977fd9, niet naar
  v6.1.0 (ea17c68). Pas v6.1.0 heeft het eigen installatiepad voor pnpm 12 [F]. Daarom
  pinnen we `pnpm/action-setup` op de commit-SHA van v6.1.0, zoals `ci.yml` al voorschrijft.
- Negatief: pnpm controleert `minimumReleaseAge` standaard ook bij installaties vanuit de
  lockfile [F]. Dependabot wacht voor versie-updates standaard 3 dagen, maar voor
  security-updates niet [F]. We leggen `cooldown: default-days: 3` voor npm expliciet vast
  in `dependabot.yml`, zodat dit niet stilletjes verandert als GitHub de standaard aanpast
  [P]. Een security-update naar een pakketversie van minder dan een dag oud kan nog steeds
  in CI falen [A]; dan gebruiken we per geval `minimumReleaseAgeExclude` [P].
- Herziening 2026-10-17 (Matthijs), na de eerste SAST-scan (ADR-0017):
  - De standaard van 1440 minuten is soepel: als geen versie in het gevraagde bereik oud
    genoeg is, neemt pnpm toch een nieuwere. Zet je `minimumReleaseAge` expliciet, dan gaat
    `minimumReleaseAgeStrict` aan en faalt de installatie in dat geval [F] (pnpm-documentatie,
    dependency resolution). We zetten `minimumReleaseAge: 1440` expliciet in
    `pnpm-workspace.yaml`: streng, 1 dag. Een verse security-update krijgt per geval een
    `minimumReleaseAgeExclude` met reden [P].
  - De cooldown van Dependabot is 7 dagen voor alle ecosystemen (npm, GitHub Actions en de
    docker-compose-mappen). Dat vertraagt alleen gewone versie-updates; security-updates
    komen direct [F]. Een week geeft meer tijd om een kwaadaardige versie te ontdekken [A].
- [Q] Een niet-officiele bron meldt dat een Dependabot-groep met `patterns: ["*"]` de
  cooldown omzeilt. Onze groep gebruikt `update-types` en geen `patterns`; we weten niet of
  die er ook onder valt.
- Gevolg: pnpm 12 schrijft de vastgepinde versie in een apart env-document vooraan in
  `pnpm-lock.yaml` (`packageManagerDependencies`) [F]. Bij het bijwerken van
  `packageManager` maken we de lockfile opnieuw met die pnpm-versie zelf; zie LES-0002.
  `scripts/ci/alles.sh` controleert dit.
- Gevolg: volgens de pnpm-documentatie rapporteren scanners die alleen het eerste document
  van de lockfile lezen ten onrechte "geen dependencies". Trivy (job `kwetsbaarheden`) las
  tot en met v0.71.x alleen het eerste document en scande dus stilletjes niets [F]. Vanaf
  v0.72.0 leest Trivy het projectdocument en slaat het env-document over [F]. Bron:
  aquasecurity/trivy#10861 (gemerged 2026-06-24); met een compare op de merge-commit
  vastgesteld dat v0.72.0 de fix bevat en v0.71.2 niet. Op PR #9 draaide Trivy v0.76 en
  herkende het `pnpm-lock.yaml`, met 0 bevindingen [F]. Pinnen we het Trivy-image op een
  digest, dan op v0.72.0 of nieuwer [P].
- [Q] SECURITY.md noemt voor 12.x geen einddatum. We weten dus niet hoe lang 12.x
  ondersteund blijft.
- [Q] Werkt Dependabot het veld `packageManager` bij? Zo niet, dan houden we de versie zelf bij.
- Omkeerbaarheid: hoog. Terug naar 10 of 11 kost een wijziging van `packageManager` en een
  opnieuw gegenereerde lockfile.

## Aanvulling (2026-11-13, de images van anderen in één pull request)

Aanleiding: LES-0013. Dependabot hoogde postgres, Keycloak, SeaweedFS en Mailpit op in
`infra/compose/`, maar niet in `infra/k8s/base/basis/`. Elke pull request faalde dan op
`scripts/ci/controleer-k8s-images.mjs` tot iemand `infra/k8s/` met de hand bijwerkte. Doel, met
akkoord van de eigenaar: één pull request van Dependabot die zo'n image overal tegelijk bijwerkt. De
controle blijft het vangnet.

Wat GitHub zegt. Gelezen op 2026-11-13 in de bron van docs.github.com (repository `github/docs`,
branch `main`); de site zelf was vanuit de sessie niet bereikbaar.

- [F] Het ecosystem `docker` werkt ook images in Kubernetes-manifests bij: "Add an entry to the
  Docker `package-ecosystem` element of your `dependabot.yml` file for each directory containing a
  Kubernetes manifest which references Docker image tags."
  https://docs.github.com/en/code-security/reference/supply-chain-security/supported-ecosystems-and-repositories#docker
- [F] Met `multi-ecosystem-groups` komen "updates across multiple package ecosystems in the same
  group [...] combined into a single pull request". De groep heeft een eigen schema; elk item in de
  groep noemt de groep met `multi-ecosystem-group` en heeft `patterns` nodig (`['*']` is alles).
  https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#multi-ecosystem-groups-
  en https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/configuring-multi-ecosystem-updates
- [F] Alleen op de groep: `milestone`, `commit-message`, `target-branch` en
  `pull-request-branch-name`. Op beide niveaus en dan opgeteld: `assignees` en `labels`.
  https://docs.github.com/en/code-security/concepts/supply-chain-security/multi-ecosystem-updates
- [F] Docker en Docker Compose krijgen alleen version updates, geen security updates. `cooldown`
  werkt voor beide met `default-days`.
  https://docs.github.com/en/code-security/reference/supply-chain-security/supported-ecosystems-and-repositories
  en de optiereferentie, sectie `cooldown`.
- [F] `directories` kan globs hebben, `directory` niet. Twee blokken van hetzelfde ecosystem mogen
  geen map delen. Optiereferentie, sectie `directories`.
- [F] De docs zeggen niet of `cooldown` en `ignore` binnen een groep per ecosystem blijven werken.
  Het schema van SchemaStore (`dependabot-2.0.json`, niet van GitHub) staat ze op de groep niet toe,
  wel op elk item. Ze staan dus per item.

Wat de code van Dependabot doet (`dependabot/dependabot-core`, `main`, gelezen op 2026-11-13; dit
is code, geen belofte):

- [F] `docker` leest in een map alleen de bestanden in die map zelf. Een YAML-bestand telt mee als het
  eerste document `apiVersion` en `kind` heeft. Images komen uit elk veld `image`. Een image in tekst,
  zoals een JSON-patch in een kustomization, ziet hij niet. `naam:tag@sha256:...` vervangt hij in
  zijn geheel, op elke plek in het bestand (`docker/lib/dependabot/docker/file_parser.rb`,
  `shared/shared_file_fetcher.rb` en `shared/shared_file_updater.rb`).
- [F] Cooldown bij Docker gebruikt alleen de publicatiedatum van Docker Hub. Voor andere registries,
  zoals quay.io (Keycloak), is er geen datum. Dan laat Dependabot de update toe, met de waarschuwing
  `cooldown_date_unavailable` (`docker/README.md`, "Cooldown publication dates"). Dat gold al voor
  compose; het is hier alleen opgeschreven.
- [F] Ook een update in een groep loopt per afhankelijkheid door dezelfde cooldown-berekening
  (`updater/lib/dependabot/updater/group_update_creation.rb`). Wat de dienst van GitHub daaromheen
  doet, is niet openbaar.

Wat er verandert:

- [F] `.github/dependabot.yml` heeft een groep `images-van-anderen` (wekelijks) met
  `docker-compose` voor `/infra/compose` en `docker` voor `/infra/k8s/base/basis`, elk met
  `patterns: ['*']` en `cooldown: default-days: 7`. Het schema staat op de groep, niet meer op het
  item voor compose (zo in het voorbeeld van GitHub; het schema van SchemaStore eist dan geen schema
  op het item). De andere items (`npm`, `github-actions`, `/infra/images`, `infra/kind/*`,
  `scripts/ci/*`) en hun `ignore`-regels blijven zoals ze waren.
- [F] `scripts/ci/controleer-dependabot-images.mjs` (in `pnpm controle`, getest in
  `scripts/ci/test-controles.sh`) faalt als een image uit compose ook in `infra/k8s/` staat en
  `dependabot.yml` die twee mappen niet in dezelfde groep bijwerkt. Op de opzet van voor deze
  aanvulling faalde hij op alle vijf de plekken in `base/basis`.

Gevolgen:

- Positief: een nieuwe versie van een van de vier images komt in één pull request voor compose en
  het cluster. De digests voor de policy-controller (ADR-0023) gaan vanzelf mee: `cluster:op` leest
  ze uit `infra/k8s/base/basis`. De scan van de images van anderen (ADR-0022) start op zo'n pull
  request, want die raakt `infra/compose/docker-compose.yml` en `infra/k8s/base/basis/`.
- Negatief: Dependabot zet alle updates van de groep in één pull request per week. Eerst kwam er een
  pull request per image. Faalt één image (de scan, de omgeving), dan wachten de andere ook. Een groep
  per image kan niet: een item hoort bij één groep, en twee items van hetzelfde ecosystem mogen geen
  map delen. [F]
- Niet bijgewerkt door Dependabot, nog met de hand [F]:
  - `alpine/socat` in de patch van `infra/k8s/overlays/lokaal/beleid/kustomization.yaml`. Die staat
    als tekst in een JSON-patch. Een pull request van Dependabot voor `infra/kind/sigstore` blijft
    daarom falen op `controleer-k8s-images.mjs`. `controleer-dependabot-images.mjs` noemt dit bestand
    als "met de hand".
  - Het node-image van kind in `infra/kind/cluster.yaml` en de manifests van de policy-controller
    (ADR-0021, ADR-0023): zoals eerder.
  - De commentaarregels in `scripts/ci/trivy/uitzonderingen-images.yaml` noemen een versie. De
    uitzonderingen zelf gelden per CVE, niet per image; ze laten een pull request niet falen.
- [P] Voor socat: de patch als eigen bestand met een veld `image` (een strategic merge patch), en dan
  `/infra/kind/sigstore` en die overlay ook in een groep. Dat raakt de opbouw van het cluster
  (ADR-0023); niet gedaan, voor de eigenaar.
- [A] Niet getoetst: dat GitHub deze configuratie aanneemt, dat Dependabot in compose en in de
  manifests dezelfde digest kiest, en dat de cooldown binnen de groep zo werkt als hierboven. Dat
  blijkt pas na de merge, onder Insights, Dependency graph, Dependabot, en in de log van de
  update-job. De controles blijven de vangrail.
- [Q] De cooldown van 7 dagen geldt in de praktijk niet voor Keycloak (quay.io), ook niet in compose.
  Accepteren, of Keycloak op een andere manier laten wachten?
- Omkeerbaarheid: hoog. Terug is de twee items weer los zetten, met een eigen schema.

## Aanvulling (2026-12-08, Dependabot zet geen labels meer)

Akkoord van Matthijs op het plan (`docs/github-actions-kostenplan.md`, Q2), 2026-12-08.

- [F] `ci.yml` start opnieuw op het type `labeled`, voor het label `cluster` (ADR-0021, aanvulling
  2026-11-12). Dependabot zet bij het openen van een pull request labels (`dependencies` en een label
  per ecosystem). De run van `labeled` brak daardoor de run van `opened` binnen een seconde af. In de
  30 dagen tot 2026-12-08 gebeurde dat bij ongeveer 40 runs; elke job van de afgebroken run kostte
  toch een minuut, samen 178 minuten (meting in het plan).
- [F] Elk item in `.github/dependabot.yml` en de groep `images-van-anderen` heeft nu `labels: []`.
  Volgens de optiereferentie van GitHub haalt een lege lijst alle labels weg, ook de standaardlabels
  (https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference,
  sectie `labels`; gelezen 2026-12-08 als samenvatting van de pagina, niet woordelijk).
- [F] Niets in de repository gebruikt die labels: de scripts kennen alleen `kwetsbaarheid-image`
  (het issue van de dagelijkse scan) en `cluster`.
- [A] Niet getoetst: dat een lege lijst op de groep is toegestaan en dat de labels van groep en item
  samen leeg blijven (de aanvulling van 2026-11-13 noemt ze "opgeteld"). Dat blijkt bij de eerstvolgende
  pull request van Dependabot: geen labels, en één run van `ci` die niet meteen is afgebroken. Neemt
  GitHub het bestand niet aan, dan staat dat onder Insights, Dependency graph, Dependabot.
- Omkeerbaarheid: hoog. Terug is de regels `labels: []` weghalen.

## Aanvulling (2026-12-09, de labels van Dependabot komen nog)

- [F] Waargenomen na de merge van de aanvulling van 2026-12-08: de pull requests #412, #413 en #414 van
  Dependabot, geopend één tot drie minuten na de merge, kregen toch `dependencies` en het label van het
  ecosystem, en elk label twee keer. Dat gaf vijf runs van `ci` per pull request in plaats van drie; de
  twaalf afgebroken runs kostten samen 10 minuten.
- [F] De optiereferentie zegt woordelijk: "You can disable all labels, including the default labels, using
  `labels: [ ]`" (gelezen 2026-12-08). Over labels bij een groep over meer ecosystems zegt ze niets.
- [Q] Een overgangseffect (de update-jobs startten zeven seconden na de merge), of werkt `labels: []` zo
  niet? Dat blijkt bij de wekelijkse run van vrijdag 2026-12-11. Blijven de labels komen, dan gaat
  `labels: []` eruit en volgt een voorstel om het aan de kant van `ci.yml` op te lossen (ADR-0021).

## Aanvulling (2026-12-15, `labels: []` gaat eruit)

Akkoord van Matthijs, 2026-12-15.

- [F] De wekelijkse run van vrijdag 2026-12-11 gaf hetzelfde beeld als 2026-12-08: de pull requests #453,
  #454, #455 en #456 kregen `dependencies` en het label van het ecosystem, elk twee keer, binnen twee
  seconden na het openen (de events van de pull requests, gelezen 2026-12-15). Het was dus geen
  overgangseffect: `labels: []` houdt de labels in deze repository niet tegen.
- [F] Vóór 2026-12-08 zette Dependabot elk label één keer (#299 en #300 van 2026-11-27: twee events
  `labeled`, drie runs van `ci`). Met `labels: []` zijn het vier events en vijf runs per pull request,
  waarvan vier binnen twee seconden afgebroken. De maatregel deed dus het omgekeerde van wat hij moest doen.
- [Q] Waarom de optie hier niet doet wat de optiereferentie zegt, is niet uitgezocht.
- Besluit: `labels: []` gaat van elk item en van de groep `images-van-anderen` af. Het bestand is weer
  gelijk aan dat van vóór 2026-12-08, op het commentaar bovenaan na.
- [F] De reden voor de maatregel is intussen weg. Sinds de aanvulling van 2026-12-09 op ADR-0021 wacht
  elke job van `ci.yml` op `wijzigingen`. Een run die binnen een seconde wordt afgebroken, kost daardoor
  hoogstens één minuut van `wijzigingen` op `ubuntu-slim` ($0,002), niet meer een minuut per job. Op
  2026-12-11 kreeg bij geen van de vier pull requests een job van de zestien afgebroken runs een runner.
- [P] Geen oplossing aan de kant van `ci.yml`. `ci.yml` blijft starten op `labeled`, voor de labels
  `cluster` en `volle-run`. Het alternatief (niet op elk label starten en het label live lezen) scheelt bij
  ongeveer 27 pull requests van Dependabot per 30 dagen hoogstens $0,11 en maakt de labels trager: een
  label zou pas bij de volgende push of een handmatige start iets doen.
- [F] Zonder `labels: []` zet Dependabot elk label weer één keer, zoals vóór 2026-12-08. Gemeten op
  2026-12-19, na de merge van #471; de merge liet Dependabot meteen draaien. De nieuwe pull request #479
  kreeg `dependencies` en `javascript` elk één keer: twee events `labeled` en drie runs van `ci`, waarvan
  twee afgebroken zonder runner. Op #476 van 2026-12-18, toen `labels: []` nog op main stond, waren het
  vier events en vijf runs. Gemeten op één pull request: de andere dertien runs van Dependabot openden
  niets nieuws. (Dit stond hier tot 2026-12-21 als aanname, met de run van 2026-12-18 als toets; #471 was
  toen nog niet gemerged.)
- Gevolg: de pull requests van Dependabot houden hun labels. Niets in de repository gebruikt ze; ze
  helpen bij het filteren in de lijst met pull requests. Q2 uit `docs/github-actions-kostenplan.md`
  vervalt als maatregel; de 178 minuten per 30 dagen die Q2 moest besparen, zijn weg door de wachtende
  jobs.
- Omkeerbaarheid: hoog, maar zie de [F]'s hierboven: `labels: []` opnieuw zetten heeft geen zin.
