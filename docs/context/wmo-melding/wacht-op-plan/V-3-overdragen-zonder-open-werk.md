# V-3: Zonder werk dat niet is afgerond, gaat er niets over

- Regel: R-010 (herverdelen en overdragen), voorlopig
- Bron: alles van de consulent in het team wat niet `afgerond` is, gaat over; per melding een
  toewijzing, een taak en een auditregel `overdragen`: C-R06, 4b (`besluiten-briefing-c.md`,
  punt 5) en R-010 [P]. Een handeling wordt helemaal of niet vastgelegd:
  `besluiten-briefing-c.md`, punt 12 [P]. Een lege lijst is geen weigering en geen raadpleging,
  dus geen auditregel: T6 in `besluiten-teamleider.md` (voor de teamwerkvoorraad) [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. `C-20` is
  consulent in `T-V1`. Aan `C-15` is in `T-V1` alleen melding `M-3` van persoon `P-3`
  toegewezen, met status `afgerond`. Er is geen taak voor `M-3`. `TL-1` draagt in één opdracht
  het werk van `C-15` in `T-V1` over aan `C-20`, met reden `afwezig`.
- Verwacht:
  - de opdracht slaagt en noemt geen enkele overgedragen melding;
  - `M-3` is nog toegewezen aan `C-15`, met status `afgerond`;
  - er komt geen toewijzing in de geschiedenis bij en er is geen taak voor `M-3`;
  - er komt in de audittrail van Vlietdorp geen regel bij: geen `overdragen` en geen
    `overdragen geweigerd`.
- Toelichting:
  - Niets over hebben is geen invoerfout en geen weigering: de teamleider mag dit werk
    overdragen, er is alleen niets.
  - Gebouwd [F]: `teOverdragen` (`domain/herverdelen.ts`) laat de afgeronde melding weg;
    `WerkOverdragen` (`werk-overdragen.ts`) schrijft per overgedragen melding een auditregel,
    dus bij nul meldingen geen. De route geeft dan een lege lijst `meldingen`; het scherm zegt
    dat er niets is overgedragen.
  - Geen unit- of integratietest toetst dit pad nu; die komt bij het overnemen van deze case.
  - Dat `C-15` toegang houdt tot de afgeronde `M-3`, is een [Q] in R-010 (GC-047); deze case
    toetst dat niet.
  - Scenario: "Zonder werk dat niet is afgerond, gaat er niets over" in
    `docs/ontwerp/concept-specificaties/overdragen.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
