# GC-149: Terugsturen zonder reden wordt geweigerd (concept)

- Regel: R-029
- Bron: besluit 5 [P].
- Peildatum: 2027-02-11 (donderdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Fatima bood `BES-1` aan. Tara stuurt terug met een lege reden. Handeling:
  `terugsturen`.
- Verwacht:
  1. De server antwoordt met HTTP 422. [P] besluit 5
  2. De stand van BES-1 blijft `wacht op toets`.
  3. In de audittrail komt precies één regel bij: handeling `terugsturen geweigerd`, objecttype `beschikking`, object
     `A-1`, actor Tara, doel `besluit toetsen`.
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Een reden van alleen spaties telt als leeg [A].
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
