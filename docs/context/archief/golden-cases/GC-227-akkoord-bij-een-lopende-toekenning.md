# GC-227: Het commando vernietigt geen zaak met een toekenning die nog loopt, ook niet met een akkoord

- Regel: R-036; R-035
- Bron: B-001, Wmo 2015 art. 5.3.4 lid 1 [F]; de toets door het commando zelf is een productregel [P] (ADR-0041, aanvulling 2026-12-24; AUD-085).
- Peildatum: 2042-02-18 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp en melding `M-1` zoals in GC-226, met een toekenning tot en met 2047-06-30. Tara gaf op 2042-02-17 akkoord, voordat
  deze regel bestond. Het commando draait op 2042-02-18.
- Verwacht:
  1. `M-1` wordt niet vernietigd. Het commando noemt `M-1` met de reden `toekenning loopt nog`.
  2. Er is een auditregel `vernietigen geweigerd`, en geen verklaring.
- Toelichting: het commando toetst op het moment zelf opnieuw, zoals bij een akkoord dat verviel (GC-185).
- Opgesteld door / datum: Claude Code / 2026-12-24
