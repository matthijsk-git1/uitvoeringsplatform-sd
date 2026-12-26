# V-I23: Een betaling komt terug en wordt één keer vervangen

- Regel: R-069
- Bron: B-007 art. 4:89 [F]; B-099 [F]; de vervangende opdracht is een eigen productregel [P] (ADR-0049, aanvulling 2026-12-26).
- Peildatum: 2027-03-05 (vrijdag)
- Gegeven: [A] De opdracht van V-I1 is `uitgevoerd` op 2027-03-03. Ivo sloot de zaak op 2027-03-04. Op 2027-03-05 komt de € 196,00 terug, omdat de rekening van Nora is opgeheven.
- Verwacht:
  1. De stand van de opdracht is `teruggeboekt`. De zaak is weer open en Ivo krijgt een taak.
  2. Ivo legt op 2027-03-08 het nieuwe rekeningnummer van Nora vast en laat een vervangende opdracht klaarzetten: € 196,00, een nieuw kenmerk van 32 tekens, en een verwijzing naar de eerste.
  3. Udo geeft haar vrij. Ivo en Ines kunnen dat niet, ook niet rechtstreeks in de database.
  4. Een tweede vervangende opdracht voor dezelfde teruggeboekte opdracht weigert ook de database.
  5. Het nagebootste systeem telt twee opdrachten. Bij Nora staat één keer € 196,00.
  6. Tot de vervangende opdracht is `uitgevoerd`, kan de zaak niet sluiten en kan er geen terugvordering worden vastgesteld.
  7. Nora moet het geld nog steeds uiterlijk 2027-04-12 hebben. De teruggeboekte betaling telt daarvoor niet.
- Toelichting:
  - [Q] F2: of het financiële pakket een teruggave doorgeeft.
  - Concept, opgesteld door Claude Code voor de eigenaar. Alle personen en nummers zijn verzonnen.
- Opgesteld door / datum: voorstel van Claude Code / 2026-12-26 (nog niet beoordeeld)
