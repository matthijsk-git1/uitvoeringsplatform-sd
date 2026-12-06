# V-WZ2: Bij een melding namens ziet de cliënt de raadplegingen van de zaak, de melder niet (concept)

- Regel: R-024 (voorstel, WZ12); R-007 (melden namens een ander)
- Bron: B-001 art. 1.1.1 (cliënt) en art. 5.3.3 (aan anderen alleen met toestemming; gelezen 2026-12-06) [F]; GC-026
  (de melder namens ziet de inhoud niet) [F]; wat de melder wel en niet ziet in de lijst: eigen productregel [P]
  (WZ10 A); ADR-0036 (voorgesteld).
- Peildatum: 2026-11-18 (woensdag)
- Gegeven: gemeente Vlietdorp. Persoon P-1 (Kees de Hoop) en persoon P-2 (Marieke Zaal) zijn al bekend. Marieke meldt
  op 2026-11-04 (woensdag) in het portaal namens Kees (melding M-2): P-2 is `melder namens`, P-1 is `cliënt`. De
  systeemactor `koppelen` koppelt beiden (handeling `koppelen` op elk van de twee personen, doel `persoon koppelen`),
  en de systeemactor `verdelen` wijst M-2 toe aan consulent C-15 (doel `werk verdelen`). Op 2026-11-18 opent C-15 M-2
  (doel `onderzoek`). Verder staat er niets over P-1 of P-2 in de audittrail. Daarna openen Marieke en Kees elk "Wie
  heeft mijn gegevens bekeken?".
- Verwacht:
  1. Kees ziet precies deze regels, zonder naam van Marieke [P] WZ10 A:
     - 18 november 2026 · Consulent Wmo · bekeken · het onderzoek naar uw situatie · bij de melding van 4 november 2026
     - 4 november 2026 · De persoon die namens u meldde · vastgelegd · een melding namens u doen · bij de melding van
       4 november 2026
     - 4 november 2026 · Automatisch · vastgelegd · uw melding aan een consulent toewijzen · bij de melding van
       4 november 2026
     - 4 november 2026 · Automatisch · vastgelegd · vaststellen wie u bent, met uw BSN (het koppelen van P-1)
  2. Marieke ziet geen regel bij M-2 over de raadpleging door C-15, en geen regel over het koppelen van P-1. Ze ziet
     wel "4 november 2026 · Automatisch · vastgelegd · vaststellen wie u bent, met uw BSN": het koppelen van haar eigen
     persoon. Haar eigen melding staat er niet (WZ5 A). [F] B-001 art. 5.3.3; [P] WZ10 A
  3. Elk van beiden laat precies één regel `raadplegen` op `raadplegingen` achter, met de eigen persoon als object en
     actor, doel `eigen zaak volgen`. [P] WZ5 A
- Toelichting:
  - Concept, opgesteld door de agent van spoor 10 voor de eigenaar. De golden case schrijft Matthijs.
  - Of de melder namens de status mag zien, is V1 (privacy officer). Dit voorstel neemt dat niet voor: ook als V1 "ja"
    wordt, zegt de lijst van raadplegingen meer dan de status.
  - Het koppelen van P-2 hangt aan M-2 via de betrokkenheid `melder namens`. De regel gaat over P-2 zelf (objecttype
    `persoon`), dus Marieke ziet hem; de regel over P-1 ziet alleen Kees.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, spoor 10, 2026-12-06)
