# GC-236: Een melding gaat naar een ander team, en het oude team kan er niet meer bij

- Regel: R-010; R-022; R-005
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0027, aanvulling 2026-12-25; AUD-017). De Wmo regelt niet hoe een
  gemeente het werk in teams organiseert (R-022). De termijn loopt vanaf de meldingsdatum: R-001 [F].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, Team Noord (`T-V1`) en Team Zuid (`T-V2`), allebei van de Wmo. Tara (`TL-1`) leidt Team Noord, Zoë (`TL-2`)
  leidt Team Zuid. Melding `M-1` ligt bij Team Noord, is toegewezen aan `C-15`, heeft status `in behandeling` en meldingsdatum `2026-11-02`.
  `C-20` is consulent in Team Zuid, en Team Zuid heeft een verdeelregel. Tara draagt `M-1` over aan Team Zuid, met de reden
  `hoort bij een ander team`.
- Verwacht:
  1. `M-1` ligt bij `T-V2` en heeft geen consulent. Status en meldingsdatum blijven gelijk.
  2. In de geschiedenis van de melding staat een rij `ander team`, van `T-V1` naar `T-V2`, met de reden en met Tara als actor.
  3. De audittrail krijgt één regel: `aan ander team overdragen`, op `M-1`, door Tara, met doel `werk verdelen`.
  4. Het systeem verdeelt `M-1` niet, ook al heeft Team Zuid een verdeelregel: de uitkomst is `al verdeeld`.
  5. Wil Tara daarna `M-1` nog aan iemand geven, dan is het antwoord `404`.
  6. Zoë wijst `M-1` toe aan `C-20`.
- Toelichting:
  - De oude consulent krijgt geen taak en geen toegang meer: de toegang volgt uit de toewijzing (T3, ADR-0020).
  - [P] Het systeem verdeelt niet opnieuw. Een mens koos dit team, en de teamleider daar weet waarom de melding er ligt.
  - De scenario's staan in `tests/specificaties/ander-team.feature`.
- Opgesteld door / datum: Claude Code / 2026-12-25
