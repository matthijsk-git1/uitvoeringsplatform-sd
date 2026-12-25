# V-I21: De database gaat verloren na een betaling

- Regel: R-069
- Bron: eigen productregel [P] (ADR-0049); AUD-038 en AUD-099 in de platformaudit.
- Peildatum: 2027-03-04 (donderdag)
- Gegeven: [A] De back-up is van 2027-02-26, voordat Ines het besluit van V-I1 vaststelde. Op 2027-03-01 volgt het besluit, op 2027-03-03 de betaling. Op 2027-03-04 is de hele database weg. De back-up wordt teruggezet in een lege database.
- Verwacht:
  1. De aanvraag van Nora is er, het besluit niet, en er is geen journaal van na 2027-02-26.
  2. Het betalen van deze gemeente staat stil. Het aanzetten lukt pas als de opdrachten sinds 2027-02-26 uit het financiële systeem zijn ingelezen.
  3. Udo ziet dan een betaling van € 196,00 zonder besluit, en koppelt haar aan de aanvraag van Nora.
  4. Stelt Ines het besluit opnieuw vast, dan komt er geen tweede opdracht: bij deze aanvraag hoort er al een.
  5. Een nieuw kenmerk is nooit gelijk aan een kenmerk van vóór het verlies.
  6. Het nagebootste systeem telt één opdracht voor Nora.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. Alle personen en nummers zijn verzonnen.
- Opgesteld door / datum: voorstel van Claude Code / 2026-12-24 (nog niet beoordeeld)
