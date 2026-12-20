# GC-131: Aanvragen vóór het onderzoek en binnen de onderzoekstermijn wordt geweigerd (concept)

- Regel: R-025; R-016
- Bron: B-001 art. 2.3.2 lid 9 [F]; B-010, B-012 en B-013 [F]; besluit 2 [P].
- Peildatum: 2027-01-25 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van `P-1` heeft meldingsdatum 2027-01-11 (maandag) en einde
  onderzoekstermijn 2027-02-22 (maandag), en is toegewezen aan `C-15`. Er is geen verstrekte versie van het verslag.
  `P-1` probeert op 2027-01-25 aan te vragen. Handeling: `aanvragen`.
- Verwacht:
  1. De server antwoordt met HTTP 422; er ontstaat geen aanvraag. [P] besluit 2
  2. De reden is dat aanvragen nog niet mogelijk is: het onderzoek is niet uitgevoerd en de onderzoekstermijn is niet
     voorbij. [F] B-001 art. 2.3.2 lid 9; R-016
  3. In de audittrail van Vlietdorp komt precies één regel bij: handeling `aanvragen geweigerd`, objecttype `melding`,
     object `M-1`, actor `P-1`. [P] besluit 2
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Eén regel bewaakt weergave en handeling: R-016 zegt in "mijn zaak" ook dat het nog niet kan (GC-085).
  - Het objecttype bij een weigering is hier de melding, omdat er nog geen aanvraag is [A]; ADR-0037 legt het vast.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
