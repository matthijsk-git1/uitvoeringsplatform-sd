# LES-0003: CI groen terwijl de lokale omgeving niet start

- Context: ontwikkelomgeving en CI
- Categorie: ontbrekende-test
- Herhaling van: nee
- Status: goedgekeurd

## Wat ging er mis

Dependabot-PR #6 hoogde `postgres:17` op naar `postgres:18`. Alle CI-checks waren groen,
maar met die wijziging stopte de postgres-container direct: vanaf 18 weigert het image een
mount op `/var/lib/postgresql/data`.

## Hoe ontdekt

Bij de review van #6, door de releasenotes en de Dockerfile van het image te lezen en de
omgeving daarna lokaal te starten. Niet door een test.

## Oorzaak

- [F] Geen enkele CI-check startte de compose-omgeving. `controles`, `geheimen` en
  `kwetsbaarheden` lezen alleen bestanden; een image-update in `infra/compose/` werd dus
  nooit uitgevoerd.
- [F] Het data-pad en het `VOLUME` van het postgres-image veranderden in 18
  (`PGDATA=/var/lib/postgresql/18/docker`, `VOLUME /var/lib/postgresql`). Bron:
  https://github.com/docker-library/postgres/blob/master/18/trixie/Dockerfile
- Onderliggende aanname: "groene CI op een Dependabot-PR betekent dat de update werkt".
  Dat klopt alleen voor wat de CI ook echt uitvoert.

## Oplossing

PR #13 zette de mount op `/var/lib/postgresql` (postgres 18.6). Deze les komt met de PR die
de omgevingstest toevoegt.

## Les

Een groene check bewijst alleen iets over wat hij uitvoert. Infrastructuur die we zelf
draaien, moet in de pipeline ook echt starten.

## Borging

- Gekozen borging: pipeline-controle. De CI-job `omgeving` start postgres en Keycloak met
  wegwerpwachtwoorden, wacht tot ze gezond zijn, en controleert:
  - dat er een database per gemeente is;
  - dat elke gemeenterol bij de eigen database kan;
  - dat elke gemeenterol niet bij de andere gemeente of de beheerdatabase kan (ADR-0003).

  Daarna ruimt de job op. Getest: met de oude mount faalt de job ("de omgeving werd niet
  gezond", met de foutmelding van postgres in het log); met de nieuwe mount slaagt hij.
- Waar: `scripts/ci/test-omgeving.sh`, `.github/workflows/ci.yml` (job `omgeving`), lokaal
  `pnpm controle:omgeving`.
