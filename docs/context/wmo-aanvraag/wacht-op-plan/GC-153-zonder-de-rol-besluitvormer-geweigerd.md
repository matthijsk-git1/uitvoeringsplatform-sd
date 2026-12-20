# GC-153: Een consulent of teamleider zonder de rol stelt niet vast (concept)

- Regel: R-030; R-005
- Bron: B-007 art. 10:3 [F]; besluit 6 [P].
- Peildatum: 2027-02-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum
  2027-01-11 (maandag), einde onderzoekstermijn 2027-02-22 (maandag) en status `in behandeling`, en is toegewezen
  aan consulent Fatima (`C-15`). Verslag `V-1` versie 1 is verstrekt op 2027-02-01 (maandag). `P-1` stemde in met
  berichten via het portaal. Op 2027-02-08 (maandag) om 10:15 Nederlandse tijd deed `P-1` aanvraag `A-1` voor `hulp
  bij het huishouden`; het einde van de beslistermijn is 2027-02-22 (maandag). Fatima bereidde conceptbeschikking
  `BES-1` voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3
  uur per week, met een motivering. Tara keurde `BES-1` goed. (a) Fatima (`C-15`, alleen de rol `consulent`)
  probeert vast te stellen en bekend te maken. (b) Een teamleider zonder de rol `besluitvormer` probeert hetzelfde.
- Verwacht:
  1. In beide gevallen antwoordt de server met HTTP 403; er wordt niets bekendgemaakt. [P] besluit 6
  2. BES-1 blijft `wacht op vaststellen` en `M-1` blijft `in behandeling`.
  3. Per poging komt er één auditregel bij: handeling `vaststellen en bekendmaken geweigerd`, objecttype
     `beschikking`, object `A-1`, doel `besluit nemen`.
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - De toewijzing van de melding geeft geen bevoegdheid om te besluiten; alleen de rol doet dat (T7).
  - [Q] Of een weigering op de rol een auditregel schrijft: bij beheer is dat 403 zonder auditregel (R-023). Hier is
    het object bekend, daarom wel [P]; ADR-0037 legt het vast.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
