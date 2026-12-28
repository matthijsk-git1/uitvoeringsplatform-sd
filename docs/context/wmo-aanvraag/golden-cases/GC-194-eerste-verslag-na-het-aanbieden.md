# GC-194: Aangeboden zonder verslag, daarna wordt het eerste verslag verstrekt

- Regel: R-028; R-030; R-016
- Bron: eigen productregel, besloten door Matthijs op 2026-12-23 (ADR-0037, aanvulling) [P]; B-001 art. 2.3.5 lid 3
  [F] als achtergrond.
- Peildatum: 2027-03-01 (maandag)
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Melding `M-1` van Kees de Hoop (`P-1`) heeft meldingsdatum 2027-01-11
  (maandag) en status `in behandeling`, en is toegewezen aan consulent Fatima (`C-15`). `P-1` stemde in met berichten
  via het portaal. Er is geen verslag verstrekt en de onderzoekstermijn eindigde op 2027-02-22 (maandag). Op
  2027-02-23 (dinsdag) deed `P-1` aanvraag `A-1` voor `hulp bij het huishouden`. Fatima bereidde conceptbeschikking BES-1
  voor: toekenning van `hulp bij het huishouden` in natura, ingangsdatum 2027-03-01, einddatum 2027-08-31, 3 uur per
  week, met een motivering.
- Verwacht:
  1. Aanbieden kan: het systeem legt vast dat er geen verstrekt verslag was. De stand is `wacht op toets`, en zonder
     nieuw verslag kan Tara goedkeuren en vaststellen zoals altijd.
  2. Verstrekt Fatima na de goedkeuring het eerste verslag (versie 1), dan is de stand `aanbieding vervallen` en geeft
     vaststellen HTTP 409 met de reden `verslag veranderd`.
  3. Na opnieuw aanbieden, toetsen en vaststellen noemt de ene beschikking versie 1 van het verslag.
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
  - [Q] Of een besluit zonder verstrekt verslag aan B-001 art. 2.3.5 lid 3 voldoet, staat open bij R-028; deze golden
    case verandert dat niet.
- Opgesteld door / datum: Claude Code / 2026-12-23
