# V-WZ1: De cliënt ziet per dag wie zijn gegevens zag, in welke rol en waarvoor (concept)

- Regel: R-024 (voorstel, `docs/ontwerp/plan-wie-zag-mijn-gegevens.md`, WZ12); R-005 (doel)
- Bron: B-019 dictum 2 (datum en doel; gelezen 2026-12-06) [F]; B-020 art. 15 lid 1 onder a [F]; de rol zonder naam, de
  samenvatting per dag, "bekeken" en "vastgelegd", de teksten en wat niet getoond wordt: eigen productregel [P] (WZ1 B,
  WZ2 C, WZ3 B, WZ5 A, WZ6 A, WZ9); ADR-0036 (voorgesteld).
- Peildatum: 2026-11-18 (woensdag)
- Gegeven: gemeente Vlietdorp. Inwoner Kees de Hoop (`BSN-A`) meldt op 2026-11-02 (maandag) om 10:00 in het portaal
  voor zichzelf (melding M-1). De systeemactor `koppelen` bevraagt de BRP, maakt persoon P-1 aan en koppelt P-1 als
  `cliënt` aan M-1 (doel `persoon koppelen`); de systeemactor `verdelen` wijst M-1 toe aan consulent C-15 (doel
  `werk verdelen`). Op 2026-11-03 opent Kees "Mijn zaken". Op 2026-11-16 opent teamleider TL-1 de teamwerkvoorraad
  met M-1 erin (doel `termijnen bewaken`). Op 2026-11-18 opent C-15 twee keer de werkvoorraad met M-1 erin en één keer
  M-1 zelf (doel `onderzoek`). Op 2026-11-18 om 15:00 opent Kees "Wie heeft mijn gegevens bekeken?".
- Verwacht:
  1. Kees ziet deze regels, de nieuwste dag eerst [P]:
     - 18 november 2026 · Consulent Wmo · bekeken, 3 keer · het onderzoek naar uw situatie · bij de melding van
       2 november 2026
     - 16 november 2026 · Teamleider · bekeken · bewaken dat uw melding op tijd wordt behandeld, zonder de inhoud · bij
       de melding van 2 november 2026
     - 2 november 2026 · Automatisch · vastgelegd · uw melding aan een consulent toewijzen · bij de melding van
       2 november 2026
     - 2 november 2026 · Automatisch · vastgelegd, 2 keer · vaststellen wie u bent, met uw BSN
     - 2 november 2026 · Automatisch · bekeken · vaststellen wie u bent, met uw BSN

     [F] B-019 dictum 2 voor datum en doel; [P] voor de rest. De teksten stelt Matthijs vast (WZ9).
  2. Geen regel noemt een naam, een intern ID of het team van C-15 of TL-1, of een tijdstip. [P] WZ1 B, WZ2 C
  3. Het melden door Kees zelf (2026-11-02) en "Mijn zaken" (2026-11-03) staan er niet. [P] WZ5 A
  4. In de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`, objecttype `raadplegingen`,
     object P-1, actor P-1, actortype `persoon`, doel `eigen zaak volgen`. [P] WZ5 A; R-005
- Toelichting:
  - Concept, opgesteld door de agent van spoor 10 voor de eigenaar. De golden case schrijft Matthijs.
  - "Consulent Wmo" en "Teamleider" volgen uit het doel: bij een toegestane handeling van een medewerker hoort elk doel
    bij precies één rol (`DOELEN_PER_ROL`, R-005). Er is geen kolom voor de rol (ADR-0036).
  - De werkvoorraad en het openen van M-1 schrijven dezelfde regel (`raadplegen` op `melding`, `onderzoek`); daarom
    "3 keer" en niet "1 keer geopend" (Z5 in `docs/dreigingsmodel/portaal.md`).
  - Het koppelen van een nieuwe persoon schrijft `raadplegen` (de BRP), `persoon aanmaken` en `koppelen`
    (`persoon-koppelen.ts`): één keer "bekeken" en twee keer "vastgelegd".
  - Dezelfde dag: in welke volgorde de regels van één dag staan, is nog niet voorgesteld; een golden case kan de
    volgorde vrijlaten.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, spoor 10, 2026-12-06)
