# GC-145: In Heuvelstad is er geen toets: Hanna stelt vast (concept)

- Regel: R-028; R-029; R-030
- Bron: besluit 5 en 6 [P].
- Peildatum: 2027-02-10 (woensdag)
- Gegeven: [A] gemeente Heuvelstad, toets `nooit`. Melding `M-1` van Anita (`P-3`) is toegewezen aan consulent Iris,
  status `in behandeling`; het verslag is verstrekt op 2027-02-01 (maandag) en `P-3` stemde in met berichten via het
  portaal. Op 2027-02-08 (maandag) deed `P-3` aanvraag `A-1` voor `begeleiding`; het einde van de beslistermijn is
  2027-02-22 (maandag). Iris bereidde conceptbeschikking `BES-1` voor (toekenning van `begeleiding` in natura,
  ingangsdatum 2027-03-01, einddatum 2027-08-31, 2 uur per week, met een motivering) en biedt haar aan. Hanna
  (rollen `teamleider` en `besluitvormer`) stelt vast en maakt bekend op 2027-02-10.
- Verwacht:
  1. Na het aanbieden is de stand van BES-1 `wacht op vaststellen`; er is geen toets. [P] besluit 5
  2. Vaststellen en bekendmaken slaagt: de dagtekening is 2027-02-10 en `M-1` is `afgerond`.
  3. Een poging om BES-1 te toetsen wordt in Heuvelstad geweigerd met HTTP 422.
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - In de testgegevens heeft niemand in Heuvelstad de rol `toetser`; de weigering volgt dan al uit de rol. De 422
    geldt voor een gemeente met de instelling `nooit` en toch een toetser.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
