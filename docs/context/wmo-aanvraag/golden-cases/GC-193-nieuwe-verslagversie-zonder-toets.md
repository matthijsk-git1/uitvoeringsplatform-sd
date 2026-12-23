# GC-193: In Heuvelstad laat een nieuwe versie van het verslag de aanbieding ook vervallen

- Regel: R-028; R-030; R-017
- Bron: eigen productregel, besloten door Matthijs op 2026-12-23 (ADR-0037, aanvulling) [P]; B-001 art. 2.3.5 lid 3
  [F] als achtergrond.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: [A] gemeente Heuvelstad, toets `nooit`. Melding `M-1` van Anita (`P-3`) is toegewezen aan consulent Iris,
  status `in behandeling`; `P-3` stemde in met berichten via het portaal. Verslag `V-1` versie 1 is verstrekt op
  2027-02-01 (maandag). Op 2027-02-08 (maandag) deed `P-3` aanvraag `A-1` voor `begeleiding`. Iris bereidde
  conceptbeschikking BES-1 voor, volledig ingevuld, en bood haar aan op versie 1 van het verslag. Op 2027-02-12
  (vrijdag) verwerkt Iris een correctie: versie 2 is verstrekt. Hanna (rol `besluitvormer`) stelt vast op 2027-02-15.
- Verwacht:
  1. Vaststellen wordt geweigerd met HTTP 409 en de reden `verslag veranderd`, ook zonder toets in deze gemeente.
  2. Na opnieuw aanbieden door Iris is de stand meteen `wacht op vaststellen`, en slaagt vaststellen met precies één
     beschikking, die versie 2 van het verslag noemt.
  3. Een nieuwe versie van het verslag ná het bekendmaken verandert niets aan de beschikking of aan de stand
     `bekendgemaakt`.
- Toelichting:
  - BES-1 is een naam voor de lezer: de beschikking heeft geen eigen ID, en het object in de audit is de aanvraag
    `A-1` (ADR-0037).
- Opgesteld door / datum: Claude Code / 2026-12-23
