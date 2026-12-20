# GC-136: Een andere inwoner, of de melder namens, kan niet aanvragen (concept)

- Regel: R-025; R-007
- Bron: B-007 art. 1:3 lid 3 (een verzoek van een belanghebbende) [F]; besluit 1 ("eerst alleen de cliënt zelf")
  [P].
- Peildatum: 2027-02-08 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Marieke (`P-2`) meldde namens Kees de Hoop (`P-1`); melding `M-1` heeft `P-1` als
  `cliënt` en `P-2` als `melder namens`. Het verslag is verstrekt op 2027-02-01. (a) `P-2` probeert bij `M-1` aan te
  vragen. (b) Een inwoner zonder betrokkenheid bij `M-1` probeert hetzelfde. Handeling: `aanvragen`.
- Verwacht:
  1. In beide gevallen antwoordt de server met HTTP 404, zonder gegevens van `M-1`. [P] besluit 1
  2. Er ontstaat geen aanvraag.
  3. Per poging komt er één auditregel bij: handeling `aanvragen geweigerd`, objecttype `melding`, object `M-1`, met
     de inwoner als actor. [P]
  4. `P-1` zelf kan daarna wel aanvragen.
- Toelichting:
  - Concept, opgesteld door Claude Code voor de eigenaar. De golden case schrijft Matthijs.
  - Aanvragen namens een ander, met een machtiging (B-007 art. 2:1), is een eigen stap.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, fase A van stap 8 en 9, 2026-12-10)
