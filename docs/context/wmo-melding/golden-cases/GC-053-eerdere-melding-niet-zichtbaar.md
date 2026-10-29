# GC-053: Een eerdere melding van dezelfde inwoner is niet zichtbaar

- Regel: D-R01 (voorbereiden: alleen de eigen melding), voorlopig; T3; R-005
- Bron: toegang alleen via toewijzing: T3 [F]. Een weigering van toegang is `404`, met een
  auditregel: R-005, ADR-0024 [F]. Geen automatische toegang tot eerdere meldingen:
  eigen productregel [P]. Auditvorm: K2, K3 en Q2 in
  `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`. Melding `M-1` van persoon `P-1` heeft
  status `in behandeling` en is toegewezen aan `C-15`. Melding `M-2` van `P-1` heeft
  status `afgerond` en is toegewezen aan `C-20`. `C-15` heeft geen toewijzing of rol die
  toegang tot `M-2` geeft. Op 2026-10-19 (maandag) vraagt `C-15` de inhoud van `M-2` op
  (handeling `raadplegen`, doel `onderzoek`).
- Verwacht:
  - het antwoord is `404`;
  - het antwoord bevat geen gegevens van `M-2` of `P-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `raadplegen geweigerd`, objecttype `melding`, object `M-2`, actor `C-15`, doel
    `onderzoek`.
- Toelichting:
  - Dat het om dezelfde inwoner gaat, geeft geen toegang. Toegang volgt de toewijzing
    (T3), en `M-2` is niet aan `C-15` toegewezen.
  - Een opgegeven doel verleent op zichzelf geen toegang (zoals GC-049).
  - Wil je consulenten eerdere meldingen laten inzien (I-009), dan wordt dat een eigen
    handeling, bijvoorbeeld `eerdere meldingen raadplegen`, met een vastgelegde reden en
    een eigen case (`besluiten-briefing-d.md`, punt 14). Tot dan volgt deze case T3.
- Opgesteld door / datum: Matthijs / 2026-10-22
