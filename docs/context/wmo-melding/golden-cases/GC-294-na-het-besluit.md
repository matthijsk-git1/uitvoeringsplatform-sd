# GC-294: Waar een zaak ligt na het vaststellen

- Regel: R-083
- Bron: eigen productregel [P], geen wettelijke regel. ADR-0053, akkoord van Matthijs op 2026-12-30.
- Peildatum: 2027-03-31 (woensdag)
- Gegeven: [A] een melding van 2027-02-01 met een besluit dat is vastgesteld op 2027-03-22.
- Verwacht:
  1. Het besluit gaat per post en de brief is nog niet weg: `versturen`, 9 dagen.
  2. Het besluit is bekendgemaakt, en de toewijzing ging op 2027-03-24 naar de aanbieder. Die antwoordde nog niet: `antwoord`, 7 dagen.
  3. De aanbieder keurt de toewijzing op 2027-03-26 af en de consulent krijgt een taak: `taak`, 5 dagen.
  4. De consulent stuurt de toewijzing op 2027-03-29 opnieuw: weer `antwoord`, 2 dagen.
  5. De aanbieder keurt haar goed, of er is geen bericht aan een aanbieder: de zaak ligt in geen stap meer.
  6. De cliënt trok de aanvraag in: ook in geen stap.
- Toelichting:
  - Bij 2 en 4 is de melding al afgerond (R-004). In de teamwerkvoorraad staat ze dan niet meer, hier wel, tot de aanbieder antwoordt.
  - Handelt de consulent de taak bij 3 af zonder opnieuw te versturen (R-033 van wmo-aanvraag), dan wacht de zaak nergens meer op.
- Opgesteld door / datum: Claude Code / 2026-12-30
