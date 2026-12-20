# GC-171: De inwoner stemt bij het aanvragen alsnog in met berichten via het portaal (concept)

- Regel: R-025 (de aanvraag); R-021; R-030
- Bron: B-007 art. 2:8 lid 1 (uitdrukkelijk kenbaar maken) en art. 2:17 [F]; B-001 art. 2.3.5 lid 2 [F]; dat de
  instemming ook voor de beschikking geldt en het portaal haar bij het aanvragen opnieuw toont: besluit 9 van
  briefing E [P]; het keuzevakje bij het aanvragen: [P] (ADR-0037, aanvulling 2026-12-20).
- Peildatum: 2027-02-08 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum 2027-01-11 (maandag) en
  status `in behandeling`. Verslag versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde bij het melden niet in
  met berichten via het portaal. `P-1` kiest in het portaal bij `M-1` de voorziening `begeleiding`, kruist aan dat hij
  berichten van de gemeente via het portaal ontvangt en bevestigt op 2027-02-08 om 10:15 Nederlandse tijd.
  Handeling: `aanvragen`.
- Verwacht:
  1. Er ontstaat aanvraag `A-1` bij `M-1`, voor `begeleiding`, met aanvraagdatum 2027-02-08. [F] B-007 art. 2:20
  2. Voor `P-1` is de instemming met berichten via het portaal vastgelegd, met het tijdstip van bevestigen en als
     herkomst het aanvragen in het portaal. [F] B-007 art. 2:8 lid 1; [P] besluit 9
  3. Voor `P-1` ontstaat een bericht van de soort `ontvangstbevestiging aanvraag` met de uiterste datum van de
     beslissing: 2027-02-22 (maandag). [F] B-007 art. 2:17; B-001 art. 2.3.5 lid 2
  4. In de audittrail van Vlietdorp komt precies één regel bij: handeling `aanvragen`, objecttype `aanvraag`, object
     `A-1`, actor `P-1`, doel `aanvraag doen`. De instemming krijgt geen eigen regel. [P] zoals bij het melden
     (ADR-0028)
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Kruist `P-1` niets aan, dan slaagt de aanvraag zonder instemming en zonder bericht, zoals voorheen; het besluit kan
    dan nog niet worden bekendgemaakt (R-030).
  - Wordt de aanvraag geweigerd (R-016, een tweede aanvraag), dan wordt de instemming niet vastgelegd.
  - [Q] Wie al aanvroeg zonder in te stemmen, kan daarna niet alsnog instemmen: daar is geen scherm voor.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, open punten van stap 8, 2026-12-20)
