# GC-147: Wie voorbereidde, toetst de eigen zaak niet (concept)

- Regel: R-029
- Bron: besluit 5 [P]; I-004 als praktijk.
- Peildatum: 2027-02-10 (woensdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. [A] Voor deze case heeft consulent Fatima (`C-15`) ook de rol `toetser`. Fatima
  biedt `BES-1` aan en probeert haar daarna zelf goed te keuren. Handeling: `toetsen`.
- Verwacht:
  1. De server antwoordt met HTTP 422 met de reden `eigen zaak`. [P] besluit 5
  2. De stand van BES-1 blijft `wacht op toets`.
  3. In de audittrail komt precies één regel bij: handeling `toetsen geweigerd`, objecttype `beschikking`, object
     `A-1`, actor `C-15`, doel `besluit toetsen`.
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - In de testgegevens van de realm heeft alleen Tara de rol `toetser`; deze case vraagt een unittest of een eigen
    testgebruiker in de integratietest, geen wijziging van de realm.
  - PL5 gaat over vaststellen, niet over toetsen: dat de toetser nooit de voorbereider is, staat in besluit 5 en hangt
    niet van PL5 af.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
