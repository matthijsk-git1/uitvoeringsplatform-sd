---
paths:
  - "apps/api/src/**/domain/**"
  - "docs/context/**"
---

# Domeinlaag

- De domeinlaag importeert geen NestJS, database-, HTTP- of UI-code.
- Gebruik de begrippen uit `docs/context/<context>/woordenlijst.md`, ook in code.
  Een melding is geen aanvraag.
- Elke regel heeft een bron uit `docs/bronnen/bronregister.md` en een geldigheidsperiode
  (ADR-0013): een `B-`bron (wetsartikel, beleidsregel, jurisprudentie) voor wat de wet eist;
  een `I-`bron of een eigen productregel met [P] voor praktijk en productkeuzes. Zet het
  regel-ID en de bron-ID in een commentaar bij de regel.
- Regels zijn deterministisch en uitlegbaar. Het regel-ID staat altijd in het commentaar bij de
  regel; een unittest bewaakt dat elk bestand in `domain/` een bestaand regel-ID noemt
  (`regel-ids.test.ts`). Een beslissing geeft de reden mee: welk feit, welke fout. Een veld
  `regel` in de uitkomst alleen als iemand het leest (een scherm, de audit of een log); de regel
  in de audit volgt pas met een ADR, bij het besluit (stap 8).
- Tijd komt binnen als parameter (peildatum). De domeinlaag leest nooit zelf de klok.
- Bedragen in centen als integer, nooit als float.
