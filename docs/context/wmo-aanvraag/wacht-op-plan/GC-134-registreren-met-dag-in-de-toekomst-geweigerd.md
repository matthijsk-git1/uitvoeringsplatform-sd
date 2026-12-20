# GC-134: Een aanvraag registreren met een dag van ontvangst in de toekomst wordt geweigerd (concept)

- Regel: R-025
- Bron: besluit 1 [P].
- Peildatum: 2027-02-10 (woensdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Fatima registreert op 2027-02-10 een aanvraag met de dag van ontvangst 2027-02-11
  (donderdag). Handeling: `aanvraag registreren`.
- Verwacht:
  1. De server antwoordt met HTTP 422; er ontstaat geen aanvraag. [P] besluit 1
  2. In de audittrail komt precies één regel bij: handeling `aanvraag registreren geweigerd`, objecttype `melding`,
     object `M-1`, actor `C-15`.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Met de dag van ontvangst 2027-02-10 (vandaag) slaagt het registreren.
  - De peildatum is de dag in Nederlandse tijd en komt als parameter binnen.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
