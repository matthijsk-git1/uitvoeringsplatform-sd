# GC-144: In Vlietdorp gaat het concept naar de toets; vaststellen vóór de toets wordt geweigerd (concept)

- Regel: R-028; R-029; R-030
- Bron: besluit 5 en 7 [P]; B-007 art. 3:46 [F].
- Peildatum: 2027-02-10 (woensdag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Fatima biedt `BES-1` aan. Daarna probeert Tara (rollen `teamleider`, `toetser`
  en `besluitvormer`) meteen vast te stellen en bekend te maken, zonder te toetsen.
- Verwacht:
  1. Na het aanbieden is de stand van BES-1 `wacht op toets`. [P] besluit 5
  2. De poging om vast te stellen krijgt HTTP 422 met de reden dat de toets ontbreekt; er wordt niets bekendgemaakt en
     `M-1` blijft `in behandeling`. [P] besluit 9
  3. De audittrail krijgt een regel `beschikking voorbereiden` (actor `C-15`, doel `besluit voorbereiden`) en een
     regel `vaststellen en bekendmaken geweigerd` (actor Tara, doel `besluit nemen`), beide met objecttype
     `beschikking` en object `A-1`.
  4. Nadat Tara BES-1 heeft goedgekeurd (handeling `toetsen`, doel `besluit toetsen`), is de stand `wacht op
     vaststellen` en slaagt vaststellen en bekendmaken.
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Tara mag toetsen en daarna dezelfde beschikking vaststellen: alleen de rollen bepalen het (PL5).
  - De namen van de standen zijn een voorstel (R-029; ADR-0037).
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
