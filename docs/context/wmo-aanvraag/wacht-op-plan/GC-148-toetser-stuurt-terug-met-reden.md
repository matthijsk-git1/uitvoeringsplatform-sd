# GC-148: De toetser stuurt terug met een reden; de consulent biedt opnieuw aan (concept)

- Regel: R-029; R-028
- Bron: besluit 5 [P]; I-004 als praktijk.
- Peildatum: 2027-02-11 (donderdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Fatima bood `BES-1` aan. Tara stuurt haar terug met de reden "de einddatum
  ontbreekt in de motivering" (synthetisch). Fatima past de motivering aan en biedt opnieuw aan; Tara keurt goed.
- Verwacht:
  1. Na het terugsturen is de stand `teruggestuurd`, en Fatima ziet de reden bij de zaak.
  2. Na het opnieuw aanbieden is de stand `wacht op toets`; na het goedkeuren `wacht op vaststellen`.
  3. De audittrail krijgt achtereenvolgens `terugsturen` (Tara, doel `besluit toetsen`), `beschikking voorbereiden`
     (`C-15`) en `toetsen` (Tara), elk met objecttype `beschikking` en object `A-1`.
  4. Het einde van de beslistermijn blijft 2027-02-22: terugsturen schort niets op. [P] besluit 3
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Verandert Fatima het concept na het goedkeuren, dan vervalt de goedkeuring en is de stand weer `concept` (R-029).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
