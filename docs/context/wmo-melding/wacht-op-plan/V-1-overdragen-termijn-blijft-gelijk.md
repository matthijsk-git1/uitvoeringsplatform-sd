# V-1: Na overdragen blijven status, meldingsdatum en onderzoekstermijn gelijk

- Regel: R-010 (herverdelen en overdragen), voorlopig; R-001
- Bron: de onderzoekstermijn loopt vanaf de melding: R-001, B-001 Wmo 2015 art. 2.3.2 lid 1 [F].
  Overdragen is eigen productregel C-R06 (`besluiten-briefing-c.md`, punt 5) [P]. "Status,
  meldingsdatum en onderzoekstermijn blijven gelijk": R-010 [P]. Reden uit de vaste lijst: C-R05
  (`besluiten-briefing-c.md`, punt 4) [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. Melding `M-1`
  van persoon `P-1` ligt bij `T-V1`, met status `in behandeling`, meldingsdatum 2026-11-02
  (maandag), einde onderzoekstermijn 2026-12-14 (maandag), en is toegewezen aan `C-15`.
  `C-20` is consulent in `T-V1`. `TL-1` draagt in één opdracht het werk van `C-15` in `T-V1`
  over aan `C-20`, met reden `afwezig`.
- Verwacht:
  - `M-1` is toegewezen aan `C-20`, en aan niemand anders;
  - `M-1` ligt nog bij `T-V1`, met status `in behandeling`, meldingsdatum 2026-11-02
    (maandag) en einde onderzoekstermijn 2026-12-14 (maandag).
- Toelichting:
  - Overdragen is geen nieuwe melding (R-001). GC-044 toetst hetzelfde bij herverdelen, met
    dezelfde datums; GC-047 toetst bij overdragen alleen de status.
  - Gebouwd [F]: `WerkOverdragen` (`werk-overdragen.ts`) verandert per melding alleen de
    toewijzing; de app-rol mag in `melding` alleen `status` en `toegewezen_aan` bijwerken
    (migratie 0007, T1 in `docs/dreigingsmodel/verdelen.md`). De termijn is afgeleid van de
    meldingsdatum (R-001).
  - Geen test toetst nu de datums na overdragen; die komt bij het overnemen van deze case.
  - Scenario: "Een teamleider draagt het werk van een consulent over aan een collega in het
    team" in `docs/ontwerp/concept-specificaties/overdragen.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
