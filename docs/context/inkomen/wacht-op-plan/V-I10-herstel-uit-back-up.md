# V-I10: Een herstel uit een back-up betaalt niet opnieuw

- Regel: R-069
- Bron: eigen productregel [P] (O3); AUD-099 in de platformaudit.
- Peildatum: 2027-03-04 (donderdag)
- Gegeven: [A] De back-up is van 2027-03-02, toen de opdracht van V-I1 `vrijgegeven` was. Op 2027-03-03 is ze `aangenomen`. Op 2027-03-04 wordt de back-up
  teruggezet.
- Verwacht:
  1. Na het herstel staat het betaalproces van deze gemeente stil. De andere gemeente betaalt door.
  2. De pogingen en standen van na de back-up zijn er nog: het betaaljournaal is alleen gegroeid.
  3. Het systeem vergelijkt elke open opdracht met het financiële systeem, op kenmerk. Een mens bekijkt de verschillen en zet het proces weer aan, met een auditregel.
  4. Het nagebootste systeem telt nog steeds één opdracht.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. Alle personen en nummers zijn verzonnen.
- Opgesteld door / datum: voorstel van Claude Code / 2026-12-24 (nog niet beoordeeld)
