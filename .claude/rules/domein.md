---
paths:
  - "apps/api/src/**/domain/**"
  - "docs/context/**"
---

# Domeinlaag

- De domeinlaag importeert geen NestJS, database-, HTTP- of UI-code.
- Gebruik de begrippen uit `docs/context/<context>/woordenlijst.md`, ook in code.
  Een melding is geen aanvraag.
- Elke regel heeft een bron (wetsartikel of beleidsregel) en een geldigheidsperiode.
  Zet de bronverwijzing in een commentaar bij de regel.
- Regels zijn deterministisch en uitlegbaar: een functie geeft een uitkomst plus de
  reden (welke regel, welk feit).
- Tijd komt binnen als parameter (peildatum). De domeinlaag leest nooit zelf de klok.
- Bedragen in centen als integer, nooit als float.
