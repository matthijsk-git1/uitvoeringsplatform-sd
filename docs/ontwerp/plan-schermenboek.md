# Plan: het schermenboek

- Datum: 2026-11-14
- **Status: besloten** (Matthijs, 2026-11-14; keuze 3 van het plan van aanpak: de afbeeldingen in de repo).
  Hoort bij `plan-van-aanpak-werkplek-acht-schermen.md` (spoor S).
- Onderzochte commit: `c4eb32d` (`main`)

## Waarom

Na elke PR een afbeelding van elk scherm in elke toestand, zonder de omgeving te starten. Matthijs ziet in de PR
wat er verandert, en de schermafdruk in de beschrijving komt uit de repo.

## Wat er al ligt

- [F] Playwright zit in `tests/` (1.65.0). De werkplek en het portaal bouwen met Vite; `vite preview` zet de
  securityheaders van het nginx-template (`apps/*/vite.config.ts`).
- [F] De componenttests hebben een nep-BFF in `App.test.tsx`; die draait in jsdom en maakt geen afbeelding.
- [F] De axe-run (`tests/toegankelijkheid/`) opent de schermen tegen de echte stack en heeft Docker nodig.
- [F] Proef op 2026-11-14 in deze omgeving, zonder Docker: de gebouwde werkplek in `vite preview`, de antwoorden
  van `/auth/ik` en `/api/werkvoorraad` nagebootst met `page.route`, en een schermafdruk van de werkvoorraad. Dat
  werkt. De Chromium hier is een andere build dan Playwright 1.65 verwacht; met een expliciet pad naar de
  browser start hij wel.

## Wat we bouwen

**Eén commando: `pnpm schermenboek`** (in `tests/schermenboek/`). Het bouwt de werkplek en het portaal, start
`vite preview` voor beide op een eigen poort, opent elk scherm in elke toestand met een nagebootste BFF en
schrijft de afbeeldingen. Geen database, geen Keycloak, geen Docker.

- **Per scherm een bestand met toestanden:** de naam, het adres, wie er is ingelogd, de antwoorden van de BFF,
  en zo nodig een handeling om in de toestand te komen (een knop, een formulier met een fout). Een nieuw scherm
  is een nieuw bestand.
- **Dezelfde voorbeeldgegevens als de componenttests.** De voorbeelden staan per scherm bij de app
  (`apps/werkplek/src/voorbeelden/`), als gewone gegevens. De nep-BFF van de componenttests en het schermenboek
  lezen dezelfde bestanden, en een test haalt elk voorbeeld door het Zod-schema van het scherm. Zo lopen de twee
  nagebootste BFF's niet uiteen. F1 zet dit op bij het opsplitsen.
- **De uitvoer:** `docs/ontwerp/schermen/<app>/<scherm>--<toestand>.png`, en een `README.md` met per scherm de
  afbeeldingen, door het commando gemaakt.
- **Formaat:** de werkplek op laptopformaat (1280 breed), het portaal op telefoon en laptop, de hele pagina.
  Vaste peildatum in het adres; de voorbeelden hebben vaste datums.
- **De CSP telt mee:** een schending van de CSP laat het commando falen (LES-0006).
- **Welke browser:** de Chromium van Playwright. Met `SCHERMENBOEK_CHROMIUM=<pad>` een andere, voor een
  omgeving zoals deze.
- **Alleen synthetisch:** verzonnen gegevens, geen BSN in een afbeelding.

## Wat erbuiten blijft

- **Geen poort in de pipeline die op pixels vergelijkt** (opdracht). Lettertypen verschillen per machine; de
  afbeeldingen zijn om naar te kijken.
- **Niet in CI.** Of CI moet bewaken dat het commando blijft werken, is een verbetering van de pipeline: een
  issue. Aanvulling 2026-12-04 (#266): CI bewaakt het nu met `pnpm schermenboek --controle` in de job `omgeving`.
  Dat opent elk scherm in elke toestand met dezelfde toetsen, maar schrijft niets en vergelijkt niet op pixels.
- **Geen nieuwe dependency.**
- **Een PR werkt alleen de afbeeldingen van de eigen schermen bij,** anders botsen de PR's op binaire bestanden.

## Stappen

| Stap | Wat | Afgerond als |
| --- | --- | --- |
| S1 | Het commando; de werkplek in elke toestand (startscherm, werkvoorraad vol en leeg, de melding, na F2 de kop en de zaak); van het portaal één afbeelding per scherm | `pnpm schermenboek` draait hier en lokaal bij Matthijs; `CLAUDE.md` noemt het commando |
| daarna | Elk spoor voegt de toestanden van het eigen scherm toe, in de PR van dat scherm | De schermafdruk in de PR komt uit het schermenboek |

Elke toestand van elk scherm van het portaal is meer werk dan deze ronde nodig heeft: een issue.

## Open punten

Geen; de afbeeldingen staan in de repo (keuze 3).
