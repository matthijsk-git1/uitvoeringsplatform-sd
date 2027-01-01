# GC-318: Een melding doorsturen naar een andere gemeente

- Regel: R-091; R-004
- Bron: B-007 art. 2:3 lid 1 [F]; B-020 art. 5 lid 1 onder c [F]; [P] ADR-0055.
- Peildatum: 2027-02-10 (woensdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Kees (`P-1`) deed op 2027-02-08 melding `M-1` en stemde in met berichten via het portaal. Hij blijkt
  al in Heuvelstad te wonen en vindt het goed dat de melding daarheen gaat. Er is geen aanvraag. Fatima (`C-15`) behandelt de zaak.
- Verwacht:
  1. Fatima stuurt de melding buiten het systeem om naar Heuvelstad, en legt vast: `andere gemeente`, Heuvelstad, 2027-02-10 en waarom.
  2. `M-1` is `afgerond` en staat niet meer in de werkvoorraad. Er is geen besluit en geen termijn voor bezwaar.
  3. Kees krijgt een bericht: naar wie, op 2027-02-10, waarom, en wat hij kan doen als het niet klopt.
  4. In Heuvelstad ontstaat er niets: het systeem stuurt zelf geen gegevens tussen gemeenten.
  5. Een dag vóór 2027-02-08 of na 2027-02-10 wordt geweigerd, en een tweede keer doorsturen ook (`doorgestuurd`).
  6. Ligt er al een aangeboden besluit, dan kan doorsturen niet (`besluit aangeboden`).
- Toelichting:
  - Een fout in de dag is 422; een zaak die al is doorgestuurd of waarvan een besluit is aangeboden, is 409.
  - Alle personen en nummers zijn verzonnen. Concept-case V-Z7 tot stap 5 van ADR-0055.
- Opgesteld door / datum: Claude Code / 2026-12-31
