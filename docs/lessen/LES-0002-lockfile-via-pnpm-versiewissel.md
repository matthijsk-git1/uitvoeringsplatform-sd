# LES-0002: Lockfile gemaakt via de pnpm-versiewissel mist het env-document

- Context: ontwikkelomgeving en CI
- Categorie: afhankelijkheid
- Herhaling van: nee
- Status: goedgekeurd

## Wat ging er mis

Na het vastleggen van `"packageManager": "pnpm@12.11.2"` faalde CI op
`pnpm install --frozen-lockfile` met `ERR_PNPM_FROZEN_LOCKFILE_WITH_OUTDATED_LOCKFILE`
("Cannot update packageManagerDependencies"). Lokaal waren `pnpm controle` en
`pnpm install --frozen-lockfile` groen.

## Hoe ontdekt

De CI-run van PR #7, job `controles`, stap "Dependencies installeren".

## Oorzaak

- [F] pnpm 12 legt de vastgepinde pnpm-versie vast in een apart env-document vooraan in
  `pnpm-lock.yaml`, onder `packageManagerDependencies`. Sinds v11.23.0 faalt
  `--frozen-lockfile` als dat blok ontbreekt of niet klopt. Bron:
  https://github.com/pnpm/pnpm/blob/main/pnpm/docs/lockfile.md en pnpm/pnpm#16477.
- [F] De lockfile was lokaal gemaakt met de globale pnpm 10.34.7, die zelf overschakelt naar
  pnpm 12.11.2. Op die manier schreef pnpm 12 het env-document niet, en controleerde hij het
  bij `--frozen-lockfile` ook niet. Rechtstreeks gestart deed pnpm 12.11.2 beide wel.
- [A] Bij de versiewissel slaat pnpm het env-document over. Waarom precies, heb ik niet in de
  code van pnpm nagezocht.
- Onderliggende aanname: "lokaal groen met `pnpm --version` = 12.11.2" betekent hetzelfde
  gedrag als in CI. Dat klopte niet, omdat de manier van opstarten verschilde.

## Oplossing

Lockfile opnieuw gemaakt met de pnpm 12.11.2-binary zelf (zonder versiewissel). De lockfile
heeft nu twee documenten: het env-document met `packageManagerDependencies` en het
projectdocument. Zie PR #7.

## Les

Maak de lockfile met precies de pnpm-versie uit `packageManager`, rechtstreeks gestart, en
vertrouw niet op de automatische versiewissel van een oudere globale pnpm.

## Borging

- Gekozen borging: pipeline-controle. `scripts/ci/alles.sh` controleert dat de lockfile de
  versie uit `packageManager` vastlegt in `packageManagerDependencies`. Dat gebeurt lokaal
  en in CI, onafhankelijk van hoe pnpm gestart is. Getest: faalt op de oude lockfile,
  slaagt op de nieuwe.
- Waar: `scripts/ci/lockfile-pnpm-versie.sh`, aangeroepen vanuit `scripts/ci/alles.sh`.
- [P] Installeer lokaal pnpm 12.11.2 globaal, zodat de versiewissel niet meer nodig is.
