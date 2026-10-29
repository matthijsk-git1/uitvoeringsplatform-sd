# GC-044: Herverdelen met reden

- Regel: C-R05 (herverdelen), voorlopig
- Bron: C-R05 is eigen productregel [P]. Nieuwe consulent moet teamlid zijn: T3 [F].
  Herverdelen vraagt een reden en schrijft een auditregel met doel `werk verdelen`:
  `besluiten-briefing-c.md`, punt 4 en 11 [P]. Overdracht wordt een taak, geen e-mail:
  uitgangspunt van briefing C, uitgewerkt in `besluiten-briefing-c.md`, punt 5, en
  ADR-0027 [P]. Termijn loopt vanaf de meldingsdatum: R-001 [F]. Namen van handelingen: K3 in `besluiten-golden-cases-personen.md`, aangevuld
  (`besluiten-briefing-c.md`, punt 11) [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. Melding
  `M-1` van persoon `P-1` ligt bij `T-V1`, met status `in behandeling`, meldingsdatum
  2026-11-02 (maandag), einde onderzoekstermijn 2026-12-14 (maandag), en is
  toegewezen aan `C-15`. `C-20` is lid van `T-V1` en beschikbaar. Er is geen taak
  voor `M-1`. `TL-1` herverdeelt `M-1` naar `C-20` met reden `te hoge belasting`.
- Verwacht:
  - `M-1` is toegewezen aan `C-20`, en aan niemand anders;
  - `M-1` ligt nog bij `T-V1`, met status `in behandeling`, meldingsdatum 2026-11-02
    (maandag) en einde onderzoekstermijn 2026-12-14 (maandag);
  - bij de herverdeling staat reden `te hoge belasting` vastgelegd;
  - precies één taak met type `overdracht`, status `open`, eigenaar `C-20`,
    gekoppeld aan `M-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `herverdelen`, objecttype `melding`, object `M-1`, actor `TL-1`, doel
    `werk verdelen`.
- Toelichting:
  - Gekozen optie bij open vraag 3 [P]: een vaste lijst `afwezig`, `uit dienst`,
    `te hoge belasting`, `anders`; bij `anders` is een toelichting verplicht. Een lijst
    is te tellen en te rapporteren; vrije tekst nodigt uit tot inhoud over de
    inwoner in een veld dat daar niet voor is.
  - Gekozen optie bij open vraag 6 [P]: verdelen is een bevoegdheid van de
    teamleider, voor het eigen team.
  - [P] De nieuwe toewijzing werkt meteen. De taak is een seintje aan `C-20`, geen
    acceptatiestap. Zonder acceptatie kan een melding nooit tussen twee consulenten
    in hangen.
  - [P] Toewijzing, reden en taak horen bij één handeling en worden samen vastgelegd
    of helemaal niet. Daarom één auditregel, ook voor de taak.
  - Status en termijn blijven gelijk: herverdelen is geen nieuwe melding (R-001).
  - Vervolgcases: reden `anders` met en zonder toelichting; herverdelen naar dezelfde
    consulent; doelconsulent afwezig.
- Opgesteld door / datum: Matthijs / 2026-10-29
