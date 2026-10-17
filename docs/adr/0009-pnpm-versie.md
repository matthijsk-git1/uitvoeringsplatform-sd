# ADR-0009: pnpm-versie vastleggen op pnpm 12

- Status: besloten
- Datum: 2026-10-16
- Beslisser: Matthijs
- Herzien: 2026-10-17, `minimumReleaseAge` streng en Dependabot-cooldown 7 dagen (zie Gevolgen)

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
