# V-I20: Het betaalproces stopt tussen de aanname en het opslaan

- Regel: R-069
- Bron: eigen productregel [P] (ADR-0049).
- Peildatum: 2027-03-03 (woensdag)
- Gegeven: [A] De opdracht van V-I1 is vrijgegeven. Het nagebootste financiële systeem neemt haar aan. Voordat het antwoord is opgeslagen, valt het betaalproces uit.
- Verwacht:
  1. In het journaal staat poging 1 zonder antwoord. De stand is `onbekend`.
  2. Na de herstart biedt het proces de opdracht niet opnieuw aan. Het vraagt de stand op bij het kenmerk en krijgt `aangenomen`.
  3. Het nagebootste systeem telt één opdracht.
  4. Een tweede poging zonder vastgelegde beslissing van een mens weigert ook de database.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. Alle personen en nummers zijn verzonnen.
- Opgesteld door / datum: voorstel van Claude Code / 2026-12-24 (nog niet beoordeeld)
