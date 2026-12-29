# LES-0038: Een gesloten pull request hield elke nieuwe digest van distroless tegen

- Context: CI, Dependabot en de basisimages (`.github/dependabot.yml`, ADR-0022)
- Categorie: aanname-zonder-bron
- Herhaling van: nee. LES-0013 gaat ook over Dependabot, met een andere oorzaak.
- Status: voorstel

## Wat ging er mis

Sinds november 2026 bracht Dependabot geen nieuwe digest van distroless meer. Daardoor miste het image van API en BFF op 2026-12-15 een
beveiligingsrelease van Node en werd `main` rood. ADR-0022 en drift-check #473 noemden de wachttijd van zeven dagen als oorzaak, als
aanname. Dat klopte niet: korter wachten had niets opgelost.

## Hoe ontdekt

Bij het oplossen van #473, door de logs van Dependabot zelf te lezen (workflow "Dependabot Updates").

## Oorzaak

Dependabot opent geen pull request als er al een is voor dezelfde versie, ook als die gesloten is zonder merge. De tag van distroless is
altijd `nonroot`, dus voor Dependabot is elke digest dezelfde versie. Toen de digest een keer met de hand werd opgehoogd, sloot Dependabot zijn
eigen #167. Vanaf dat moment gold elke nieuwe digest als "bestaat al". De run bleef groen.

## Oplossing

Distroless zit in een eigen groep, waarvoor Dependabot alleen de open pull requests meeneemt, en Dependabot kijkt elke werkdag
(ADR-0022, aanvulling 2026-12-29).

## Les

Komt Dependabot niet, lees dan eerst de log van zijn run voordat je de instellingen verandert.

## Borging

- Gekozen borging: de groep in `.github/dependabot.yml`, met de reden erbij, en een pipeline-controle als vangnet: mist een
  beveiligingsrelease van Node na zeven dagen, dan faalt die, en de melding zegt hoe het met de hand gaat. Dat de groep werkt bij alleen een
  nieuwe digest, is nog een aanname tot de eerstvolgende digest.
- Waar: `.github/dependabot.yml` en `scripts/ci/controleer-node-versie.mjs`.
