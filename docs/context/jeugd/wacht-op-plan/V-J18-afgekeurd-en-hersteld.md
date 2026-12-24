# V-J18: Een afgekeurde toewijzing herstellen zonder dubbel te verzenden

- Regel: R-045
- Bron: B-061 OP286, IV028, IV066 en TR056 [F].
- Peildatum: 2027-03-17 (woensdag)
- Gegeven: [A] Toewijzing `JT-1` met toewijzingsnummer 1 ging als bericht `JU-1` weg op 2027-03-15. Op 2027-03-17 komt
  een retourbericht met een retourcode. Jasmijn drukt twee keer kort na elkaar op opnieuw versturen.
- Verwacht:
  1. `JT-1` is `afgekeurd` en Jasmijn heeft één taak met de retourcode.
  2. Er ontstaat precies één nieuw bericht `JU-2`, met een nieuwe identificatie en toewijzingsnummer 1.
  3. De tweede klik verandert niets.
  4. Na een retourbericht zonder retourcodes is `JT-1` `geaccepteerd`. Het scherm zegt dat de start van de hulp niet
     bekend is.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. Alle personen en nummers zijn verzonnen.
- Opgesteld door / datum: voorstel van Claude Code / 2026-12-22 (nog niet beoordeeld)
