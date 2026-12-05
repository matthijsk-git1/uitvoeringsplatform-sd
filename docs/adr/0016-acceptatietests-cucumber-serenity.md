# ADR-0016: Acceptatietests: Cucumber, Serenity/JS en een API-driver; TypeScript via Node type stripping

- Status: besloten
- Datum: 2026-10-16
- Beslisser: Matthijs (akkoord via het plan voor de testarchitectuur)

## Context

ADR-0006 legt drie lagen vast: specificaties in domeintaal (`tests/specificaties/`), een DSL
volgens het screenplay pattern (`tests/dsl/`) en drivers (`tests/drivers/`). Geselecteerde
kernhandelingen moeten via een browser- én een API-driver werken. ADR-0002 noemt Serenity/JS
en Playwright, maar niet hoe de Gherkin-specificaties worden uitgevoerd. De API voor de
werkvoorraad bestaat; de scenario's van `werkvoorraad.feature` draaien nog nergens.

- [F] `@cucumber/cucumber` 13.3.0 ondersteunt Node 22, 24 en 26; `@serenity-js/cucumber` 3.49.0
  ondersteunt Cucumber ^13 (npm, 2026-10-16).
- [F] Node 24.21 stript TypeScript-types bij het laden (`process.features.typescript`), mits
  de code alleen weg te strippen syntax gebruikt.

## Opties

### Uitvoeren van de specificaties
- Cucumber met Serenity/JS: de `.feature`-bestanden zijn zelf de test; Serenity levert het
  screenplay pattern en de rapportage.
- Playwright of Vitest zonder Cucumber: de specificaties moeten dan met de hand worden
  nagebouwd, en lopen uit de pas met de goedgekeurde tekst.

### TypeScript laden
- Node type stripping: geen extra dependency; geen enums, parameter properties of namespaces.
- `tsx` of `ts-node`: alle syntax, maar een extra dependency en een loader.

### Waar ze draaien
- In de bestaande job `omgeving`: de database en Keycloak draaien daar al.
- Een aparte job: de omgeving twee keer opstarten.

## Besluit

- Cucumber 13 met Serenity/JS 3.49 (`core`, `cucumber`, `assertions` en `console-reporter`),
  plus `kysely` en `pg` voor de database-driver, alleen in `tests/package.json`. De API-driver
  gebruikt `fetch` uit Node; `@serenity-js/rest` (en daarmee axios) is niet nodig, omdat de
  HTTP-details toch in de driver zitten.
- TypeScript via Node type stripping, afgedwongen met `erasableSyntaxOnly`.
- De DSL kent alleen poorten (Serenity-abilities): `WerkMetHetPlatform` en `Testgegevens`. De
  API-driver en de database-driver implementeren ze. Een latere browserdriver implementeert
  dezelfde poort.
- De scenario's draaien in de job `omgeving`, tegen de gebouwde API (`node dist/main.js`) met de
  echte database en Keycloak.
- `tests/scenarios.ts` noemt elk scenario: uitgevoerd, of uitgesteld met reden. Cucumber draait
  alleen de uitgevoerde, met `strict`. `pnpm controle` faalt als een scenario in geen van beide
  lijsten staat.

## Gevolgen

- Positief: de goedgekeurde specificaties zijn zelf uitvoerbaar; een uitgesteld scenario is
  zichtbaar, met reden, en kan niet stilletjes vergeten worden.
- Negatief: vijf nieuwe dependencies in de testcode (Cucumber en vier Serenity/JS-pakketten),
  met hun transitieve afhankelijkheden.
- Negatief: geen HTML-rapport van Serenity BDD (vraagt Java); alleen de console.
- Negatief: via `@serenity-js/core` > `fast-glob` > `micromatch` komt `braces` <= 3.0.3 mee
  (GHSA-vfj7-8cjw-p6xm, high: DoS bij diep geneste glob-patronen), zonder patch op 2026-10-16.
  Besluit (Matthijs): een gerichte uitzondering in `pnpm-workspace.yaml` (`audit.ignore`),
  alleen voor deze GHSA. Het pakket zit alleen in `tests/`, en de patronen komen niet van
  buiten [A]. Herzien zodra er een patch is, uiterlijk 2027-01-16.
- [F] De browserdriver komt pas met een inlog- en werkvoorraadscherm in de werkplek. _Correctie (2026-12-05,
  drift): was een [Q]. Gebouwd op 2026-10-17 (`tests/drivers/browser/`, ADR-0006, aanvulling 2026-10-17); sinds
  ADR-0026 ook voor het portaal._
- Omkeerbaarheid: hoog; de specificaties en de DSL hangen niet van de driver af.
