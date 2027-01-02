---
paths:
  - "tests/**"
  - "scripts/ci/alles.sh"
  - "scripts/ci/test-omgeving.sh"
  - "docs/ontwerp/schermen/**"
---

# Testcommando's

Hoe je een test schrijft, staat in `.claude/rules/testen.md`.

- `pnpm controle`: alle controles die de pipeline ook draait, behalve de omgevingstest; vereist kubectl en de
  binaries van postgres (`initdb`, `pg_ctl`, `psql`, `pg_dump`, `pg_restore`; voor `scripts/ci/test-herstel-audit.sh`,
  `test-herstel-zaken.sh`, `test-herstel-toegang.sh`, `test-herstel-register.sh`, `test-inrichten.sh`,
  `test-rollen.sh` en `test-herstel-geheugen.sh`)
- `pnpm controle:omgeving`: start postgres en Keycloak met wegwerpwachtwoorden, controleert
  gezondheid en de scheiding tussen gemeenten, draait de migraties en de integratietests van de
  API, start de gebouwde API en voert de specificaties uit (Cucumber en Serenity/JS,
  ADR-0016; met de gebouwde kennisgever ernaast, elke seconde een ronde, voor de mail in Mailpit, en daarna geen adres
  in zijn log; en met de gebouwde ketenverzender ernaast, elke seconde een ronde, voor de toewijzing naar de aanbieder,
  en daarna geen BSN en geen mislukte ronde in zijn log; ook naast de run via de browser; net zo het betaalproces met het nagebootste financiële systeem, voor het betalen van bijzondere bijstand (ADR-0049), en daarna geen BSN of rekeningnummer in hun logs; de scenario's over vernietigen starten het gebouwde commando dat vernietigt, met `--voer-uit` en altijd met `--zaak` voor hun eigen zaken, ADR-0041), zet per realm een wegwerpsecret voor de clients `werkplek` en `portaal` en start de
  BFF (ADR-0018), voert de specificaties nog eens uit via de werkplek en het portaal in Chromium onder de
  securityheaders van nginx (browserdriver; elke CSP-schending faalt, LES-0006;
  ADR-0006), controleert de toegankelijkheid van de werkplek met axe op laptopformaat en op 320 pixels breed (WCAG A en AA; met de ketenverzender ernaast, voor de taak retourbericht), start de gebouwde
  kennisgever (een ronde per gemeente, netjes stoppen, geen adres in de log; ADR-0031) en de gebouwde ketenverzender
  (een ronde per gemeente, de probe, netjes stoppen, geen BSN in de log; ADR-0038), start de BFF
  van het portaal en het portaal en controleert dat met axe op elk scherm, op telefoon- en
  laptopformaat, zonder horizontaal scrollen (ADR-0026), toetst Terug na uitloggen in werkplek en portaal
  (`terug-na-uitloggen`, VS8) en wegklikken uit het verslag met wijzigingen die nog niet zijn opgeslagen
  (`wegklikken-verslag`, #272), en ruimt op (vereist
  Docker, jq, `pnpm install` en de poorten 5173 en 5174 vrij). In CI twee jobs, elk met een eigen omgeving
  (`OMGEVING_DEEL`, ADR-0021, aanvulling 2026-12-21): `omgeving` draait alles behalve de specificaties via de browser
  (`basis`), `omgeving-browser` zet de omgeving op en draait alleen de specificaties via de browser (`browser`); zonder
  `OMGEVING_DEEL` alles, een andere waarde faalt. Niet tegelijk in één omgeving: testgebruikers en inloglimiet zijn
  gedeeld (LES-0011, LES-0016)
- `pnpm --filter @uitvoeringsplatform/acceptatietests terug-na-uitloggen`: Kees in het portaal en Fatima in de
  werkplek loggen uit en gaan Terug; de HTML moet `Cache-Control: no-store` hebben en daarna staan er geen
  gegevens en geen knop Uitloggen meer (dreigingsmodel `verslag.md` I5, VS8). In de volledige Chromium
  (`channel: 'chromium'`) met de bfcache aan. Vereist een draaiende werkplek en portaal (`WERKPLEK_URL`,
  `PORTAAL_URL`); draait in `pnpm controle:omgeving` en `pnpm cluster:specificaties`
- `pnpm --filter @uitvoeringsplatform/acceptatietests wegklikken-verslag`: Fatima volgt een link in de kop vanuit het
  verslag; de browser vraagt of zij de pagina wil verlaten, maar alleen als er wijzigingen zijn die niet zijn opgeslagen
  (#272). Vereist een draaiende werkplek (`WERKPLEK_URL`) en de database; draait in `pnpm controle:omgeving`
- `BROWSER_SPOREN=<map>` bij de specificaties via de browser, bij axe, `terug-na-uitloggen` en `wegklikken-verslag`: bij een fout een
  Playwright-trace (zip) en een schermafdruk per pagina in die map; in CI een artefact als de job
  `omgeving`, `omgeving-browser` of `cluster` faalt
- `pnpm schermenboek`: bouwt werkplek en portaal en het overzicht van de bouwstenen (`packages/design-system/overzicht/`,
  met de vite van de werkplek; app `bouwstenen`), start ze in `vite preview` op een vrije poort (naast `pnpm lokaal`)
  met een nagebootste BFF (`page.route`) en legt elk scherm in elke toestand vast in `docs/ontwerp/schermen/`
  (`<app>/<scherm>--<toestand>[--<formaat>].png`, met een gegenereerde `README.md`; wat er niet meer is, gaat weg).
  Per scherm een bestand in `tests/schermenboek/<app>/`; werkplek en portaal lezen de voorbeelden van hun
  componenttests (`apps/<app>/src/voorbeelden/`). Faalt op een schending van de CSP, een verzoek zonder nagebootst
  antwoord, een BSN op het scherm of een scherm dat op 320 pixels breder is dan het venster (WCAG 1.4.10). Geen database, Keycloak of Docker, en geen vergelijking op pixels. Met
  `--controle` alles openen en niets schrijven; zo draait het in de CI-job `schermenboek` (#266; een eigen job sinds 2026-12-12, ADR-0021). `SCHERMENBOEK_CHROMIUM=<pad>`
  voor een andere Chromium dan die van Playwright. Met `pnpm schermenboek <app>/<scherm> ...` (of `<app>`) alleen
  die schermen; de rest blijft staan. Het lettertype verschilt per machine: een PR legt alleen de eigen schermen
  vast, alle schermen alleen als de kop of een gedeelde bouwsteen verandert, en dan op Linux met de Chromium van
  Playwright (zoals in de cloudomgeving), waar de afbeeldingen in de repo vandaan komen. Vraagt Node 22.15 of nieuwer
  (de ingang `tests/schermenboek/start.mjs` toetst dat en laadt de TypeScript zelf)
- `tests/scenarios.ts`: elk scenario uit `tests/specificaties/` staat erin, uitgevoerd of
  uitgesteld met reden; `pnpm controle` bewaakt dat. `ALLEEN_VIA_DE_API` noemt uitgevoerde
  scenario's die de browserrun overslaat, elk met reden (ADR-0006). `IN_HET_CLUSTER` noemt de scenario's die de
  job `cluster` op een PR draait: per specificatie met een scenario via de browser minstens één en hoogstens twee
  (ADR-0006, aanvulling 2026-12-12); een nieuwe specificatie krijgt er dus een regel
