# GC-070: De cliënt ziet per dag wie zijn gegevens zag, in welke rol en waarvoor

- Regel: R-024; R-005 (doel)
- Bron: B-019 dictum 2 (datum en doel) en B-020 art. 15 lid 1 onder a [F]; de rol zonder naam, de samenvatting per dag,
  "bekeken" en "vastgelegd", de teksten bij het doel en wat niet getoond wordt: eigen productregel [P] (WZ1 B, WZ2 C,
  WZ3 B, WZ5 A, WZ6 A, WZ9; besloten door Matthijs, 2026-12-07); ADR-0036.
- Peildatum: 2026-11-18 (woensdag)
- Gegeven: gemeente Vlietdorp. Inwoner Kees de Hoop (`BSN-A`) meldt op 2026-11-02 (maandag) om 10:00 in het portaal
  voor zichzelf: melding M-1 met meldingsdatum 2026-11-02. Om 10:00 bevraagt de systeemactor `koppelen` de BRP, maakt
  persoon P-1 aan en koppelt P-1 als cliënt aan M-1 (drie regels op persoon P-1, doel `persoon koppelen`). Om 10:01
  wijst de systeemactor `verdelen` M-1 toe aan consulent C-15 (doel `werk verdelen`). Op 2026-11-03 opent Kees "Mijn
  zaken". Op 2026-11-16 om 09:00 opent teamleider TL-1 de teamwerkvoorraad met M-1 erin (doel `termijnen bewaken`). Op
  2026-11-18 tussen 09:00 en 11:00 opent C-15 twee keer de werkvoorraad met M-1 erin en één keer M-1 zelf (doel
  `onderzoek`). Op 2026-11-18 om 15:00 opent Kees "Wie zag mijn gegevens?".
- Verwacht:
  1. Kees krijgt precies deze vijf regels (datum, rol, wat, aantal, doel, meldingsdatum); de eerste drie in deze
     volgorde, de laatste twee in elke volgorde:
     - 2026-11-18, `consulent`, `bekeken`, 3 keer, `het onderzoek naar uw situatie`, melding van 2026-11-02
     - 2026-11-16, `teamleider`, `bekeken`, 1 keer, `bewaken dat uw melding op tijd wordt behandeld, zonder de inhoud`,
       melding van 2026-11-02
     - 2026-11-02, `automatisch`, `vastgelegd`, 1 keer, `uw melding aan een consulent toewijzen`, melding van 2026-11-02
     - 2026-11-02, `automatisch`, `vastgelegd`, 2 keer, `vaststellen wie u bent, met uw BSN`, zonder melding
     - 2026-11-02, `automatisch`, `bekeken`, 1 keer, `vaststellen wie u bent, met uw BSN`, zonder melding
  2. Geen regel noemt een naam, een intern ID, het team van C-15 of TL-1, of een tijdstip.
  3. Het melden door Kees zelf (2026-11-02) en "Mijn zaken" (2026-11-03) staan er niet.
  4. In de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`, objecttype `raadplegingen`,
     object P-1, actor P-1, actortype `persoon`, doel `eigen zaak volgen`.
- Toelichting:
  - Datum en doel eist de bron (B-019 dictum 2); de rol, het aantal en de melding zijn een productkeuze.
  - De rol volgt uit het doel: bij een toegestane handeling van een medewerker hoort elk doel bij precies één rol
    (`DOELEN_PER_ROL`, R-005). Er is geen kolom voor de rol (ADR-0036).
  - De werkvoorraad en het openen van M-1 schrijven dezelfde regel (`raadplegen` op `melding`, doel `onderzoek`);
    daarom "3 keer" (Z5 in `docs/dreigingsmodel/portaal.md`).
  - Het koppelen van een nieuwe persoon schrijft `raadplegen` (de BRP), `persoon aanmaken` en `koppelen`: één keer
    "bekeken" en twee keer "vastgelegd". Die regels gaan over de persoon, niet over de melding.
  - Binnen een dag staat de groep met de laatste regel eerst: het toewijzen (10:01) voor het koppelen (10:00). Het
    koppelen schrijft zijn drie regels in één transactie, met hetzelfde tijdstip; de volgorde van die twee groepen is
    daarom vrij.
  - Op het scherm staat een regel als "Bekeken, 3 keer" onder de datum; die tekst toetst de componenttest van het
    portaal.
- Opgesteld door / datum: Matthijs / 2026-12-07
