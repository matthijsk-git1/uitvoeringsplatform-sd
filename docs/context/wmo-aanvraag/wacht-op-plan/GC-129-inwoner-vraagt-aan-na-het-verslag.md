# GC-129: De inwoner vraagt aan na een verstrekt verslag (concept)

- Regel: R-025 (de aanvraag); R-026; R-016; R-005
- Bron: B-007 art. 1:3 lid 3, 4:2 lid 1, 2:17 en 2:20 [F]; B-001 art. 2.3.2 lid 9 en art. 2.3.5 lid 2 [F]; de knop
  en de bevestiging als bericht: besluit 1 [P]; het doel: [Q] in R-025.
- Peildatum: 2027-02-08 (maandag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. `P-1` kiest in het portaal bij `M-1` de voorziening `hulp bij het huishouden`, ziet
  zijn naam en adres uit de BRP en bevestigt op 2027-02-08 om 10:15 Nederlandse tijd. Handeling: `aanvragen`.
- Verwacht:
  1. Er ontstaat aanvraag `A-1` bij `M-1`, voor `hulp bij het huishouden`, met aanvraagdatum 2027-02-08 en het
     tijdstip van bevestigen. [F] B-007 art. 2:20
  2. Het antwoord noemt de uiterste datum van de beslissing: 2027-02-22 (maandag). [F] B-001 art. 2.3.5 lid 2; R-026
  3. Voor `P-1` ontstaat een bericht van de soort `ontvangstbevestiging aanvraag` met het tijdstip, de voorziening en
     die datum. [F] B-007 art. 2:17; [P] besluit 1
  4. De status van `M-1` blijft `in behandeling`; de reactie op het verslag verandert niet.
  5. In de audittrail van Vlietdorp komt precies één regel bij: handeling `aanvragen`, objecttype `aanvraag`, object
     `A-1`, actor `P-1`, doel `aanvraag doen`. [P] besluit 11; het doel is een voorstel (R-025)
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - De aanvraag is onveranderlijk: datum, tijdstip en voorziening veranderen daarna niet (R-025).
  - De naam van de berichtsoort is een voorstel; ze komt in R-021 en ADR-0031 bij de bouw (stap B4).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
