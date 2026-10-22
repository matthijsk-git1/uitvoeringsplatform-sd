# GC-042: Verdeelregel vindt geen consulent: niemand beschikbaar

- Regel: C-R02, C-R03 (geen kandidaat: optie A), C-R04; voorlopig
- Bron: C-R02, C-R03 en C-R04 zijn eigen productregel [P]. Een melding ligt bij precies
  één team: T3 [F]. Auditregel met doel: R-005, ADR-0024 [F]. Namen van handelingen: K3 in `besluiten-golden-cases-personen.md`, aangevuld
  (`besluiten-briefing-c.md`, punt 11) [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Heuvelstad, team `T-H1`, teamleider `TL-2` van `T-H1`.
  Melding `M-1` van persoon `P-1` ligt bij `T-H1`, met status `nieuw` en nog geen
  consulent. `T-H1` heeft alleen de leden `C-15` en `C-20`. Beiden zijn afwezig van
  2026-11-16 (maandag) tot en met 2026-11-20 (vrijdag). Op de peildatum voert het
  systeem verdeelregel `VR-H1`, versie 1, één keer uit voor `M-1`.
- Verwacht:
  - `M-1` heeft geen consulent;
  - `M-1` ligt nog bij `T-H1` en heeft nog status `nieuw`;
  - vastgelegd staat: verdeelregel `VR-H1`, versie 1, uitkomst geen consulent, reden
    `niemand beschikbaar`;
  - precies één signaal voor `TL-2`, gekoppeld aan `M-1`, met reden
    `niemand beschikbaar`; het signaal bevat van `M-1` alleen het ID, geen inhoud;
  - in de audittrail van Heuvelstad komt precies één regel bij: handeling
    `toewijzen zonder consulent`, objecttype `melding`, object `M-1`, actor de
    systeemactor, doel `werk verdelen`.
- Toelichting:
  - Gekozen optie bij open vraag 2: optie A [P], zie GC-041.
  - [P] Wie afwezig is, doet niet mee aan de caseloadtelling. De peildatum valt binnen
    de afwezigheid van beiden (maandag 2026-11-16 is de eerste dag).
  - Hoe afwezigheid wordt ingevoerd en door wie, is geen onderdeel van deze case; hier
    staat ze vast in de testdata. Zie `twijfels-briefing-c.md`.
  - De reden is anders dan bij GC-041, zodat de teamleider ziet wat er speelt: een
    configuratieprobleem (wijk onbekend) of een bezettingsprobleem (niemand er).
- Opgesteld door / datum:
