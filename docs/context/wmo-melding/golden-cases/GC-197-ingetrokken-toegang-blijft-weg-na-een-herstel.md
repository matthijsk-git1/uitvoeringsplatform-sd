# GC-197: Wie vlak vóór een herstel niet meer bij een zaak kon, kan dat erna ook niet

- Regel: R-010; R-022; R-023; R-041 van jeugd
- Bron: eigen productregel [P], besloten door Matthijs op 2026-12-23 (ADR-0035, aanvulling "toegang na een herstel"); B-020
  art. 32 [F] als achtergrond.
- Peildatum: 2027-02-10 (woensdag)
- Gegeven: [A] gemeente Vlietdorp, met een Wmo-team en een Jeugdteam. Tess en Tom leiden beide teams; Joost en Jasmijn zijn in beide
  consulent. Joost heeft melding `M-1` en aanvraag jeugdhulp `JA-1`, Jasmijn melding `M-2`. Dan maakt de gemeente een back-up.
  Daarna draagt Tom het werk van Joost over aan Jasmijn, met de reden `uit dienst`, en beëindigt de beheerder de lidmaatschappen van
  Joost en Tess. De beheerder zet de back-up terug.
- Verwacht:
  1. Tess ziet in de teamlijsten `niets`, en `JA-1` toewijzen wordt `geweigerd`.
  2. Joost opent `M-1` en `JA-1`: beide `geweigerd`.
  3. `M-1` en `JA-1` staan bij Jasmijn, en zij `mag` ze openen. Tom, bij wie niets veranderde, houdt zijn teams.
- Toelichting:
  - Een consulent krijgt toegang door de toewijzing van de zaak, niet door het lidmaatschap. Daarom blijven ook de toewijzingen gelden.
  - Een lid dat na de back-up in een team kwam, komt niet vanzelf terug. De beheerder krijgt een lijst.
  - De test is een geval in `scripts/ci/test-herstel-toegang.sh`, met een echte back-up en een echt herstel.
- Opgesteld door / datum: Claude Code / 2026-12-23
