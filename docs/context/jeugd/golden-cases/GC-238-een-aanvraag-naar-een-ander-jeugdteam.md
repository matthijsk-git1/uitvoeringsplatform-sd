# GC-238: Een aanvraag jeugdhulp gaat naar een ander Jeugdteam

- Regel: R-041; R-010 van wmo-melding
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0027, aanvulling 2026-12-25; AUD-017). B-020 art. 5 lid 1 onder c en f
  [F] als achtergrond: niet meer gegevens dan nodig, en vertrouwelijk.
- Peildatum: 2027-02-22 (maandag)
- Gegeven: [A] gemeente Vlietdorp met de Jeugdteams `jeugd` en `jeugd-oost`. Joost (`u-joost`) leidt `jeugd`, `u-ander` leidt `jeugd-oost`.
  Aanvraag `JA-1` ligt bij `jeugd`, is ontvangen op `2027-02-08`, en Jasmijn (`u-jasmijn`) heeft haar opgepakt. Joost draagt `JA-1` over aan
  `jeugd-oost`, met de reden `hoort bij een ander team`.
- Verwacht:
  1. `JA-1` ligt bij `jeugd-oost` met de stand `nog niet toegewezen`. De datum van ontvangst blijft gelijk.
  2. Opent Jasmijn `JA-1` daarna, dan is dat `raadplegen geweigerd`. Wijst Joost haar daarna nog toe, dan is dat `toewijzen geweigerd`.
  3. Joost ziet in de lijst van zijn team alleen `JA-2` nog.
  4. `u-ander` wijst `JA-1` toe aan `u-jip` zonder reden, en Jip opent haar met de stand `toegewezen`.
  5. De overdracht geeft één auditregel `aan ander team overdragen`.
- Toelichting:
  - [P] De eerste toewijzing in het nieuwe team vraagt geen reden: er is niemand van wie de aanvraag weggaat.
  - Een aanvraag jeugdhulp gaat nooit naar een team van de Wmo, en andersom ook niet (R-041, ADR-0042). De database weigert dat ook.
- Opgesteld door / datum: Claude Code / 2026-12-25
