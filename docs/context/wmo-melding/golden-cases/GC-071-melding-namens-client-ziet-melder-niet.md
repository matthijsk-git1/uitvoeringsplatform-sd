# GC-071: Bij een melding namens ziet de cliënt de raadplegingen van de zaak, de melder niet

- Regel: R-024; R-007 (melden namens een ander)
- Bron: B-001 art. 1.1.1 (cliënt) en art. 5.3.3 (aan anderen alleen met toestemming) [F]; GC-026 (de melder namens
  ziet de inhoud niet) [F]; wat de melder wel en niet ziet in de lijst: eigen productregel [P] (WZ10 A; besloten door
  Matthijs, 2026-12-07); ADR-0036.
- Peildatum: 2026-11-18 (woensdag)
- Gegeven: gemeente Vlietdorp. Persoon P-1 (Kees de Hoop) en persoon P-2 (Marieke Zaal) zijn al bekend. Marieke meldt
  op 2026-11-04 (woensdag) om 10:00 in het portaal namens Kees: melding M-2 met meldingsdatum 2026-11-04; P-2 is
  melder namens, P-1 is cliënt. De audittrail krijgt om 10:00 `melding indienen` op M-2 door P-2 (actortype `persoon`,
  doel `melden`) en `koppelen` op P-1 en op P-2 door de systeemactor `koppelen` (doel `persoon koppelen`), en om 10:01
  het toewijzen van M-2 aan consulent C-15 door de systeemactor `verdelen` (doel `werk verdelen`). Op 2026-11-18 om
  09:00 opent C-15 M-2 (doel `onderzoek`). Verder staat er niets over P-1 of P-2 in de audittrail. Om 15:00 openen
  Marieke en Kees elk "Wie zag mijn gegevens?".
- Verwacht:
  1. Kees krijgt precies deze vier regels; de eerste twee in deze volgorde, de laatste twee in elke volgorde:
     - 2026-11-18, `consulent`, `bekeken`, 1 keer, `het onderzoek naar uw situatie`, melding van 2026-11-04
     - 2026-11-04, `automatisch`, `vastgelegd`, 1 keer, `uw melding aan een consulent toewijzen`, melding van 2026-11-04
     - 2026-11-04, `melder namens`, `vastgelegd`, 1 keer, `een melding namens u doen`, melding van 2026-11-04
     - 2026-11-04, `automatisch`, `vastgelegd`, 1 keer, `vaststellen wie u bent, met uw BSN`, zonder melding
  2. Marieke krijgt precies één regel: 2026-11-04, `automatisch`, `vastgelegd`, 1 keer,
     `vaststellen wie u bent, met uw BSN`, zonder melding (het koppelen van haar eigen persoon P-2).
  3. Niemand ziet de naam van de ander.
- Toelichting:
  - De zaak is van de cliënt (art. 1.1.1). De melder hoort niets over de zaak (art. 5.3.3); of hij de status mag zien,
    is V1 (privacy officer). Ook als V1 "ja" wordt, zegt de lijst van raadplegingen meer dan de status.
  - Het melden door Marieke is voor Kees iets wat een ander deed: op het scherm "De persoon die namens u meldde". Voor
    Marieke zelf is het een eigen handeling, en die staat er niet (WZ5 A).
  - Het koppelen van P-2 gaat over Marieke zelf (objecttype `persoon`), dus zij ziet die regel; de regel over P-1 ziet
    alleen Kees.
- Opgesteld door / datum: Matthijs / 2026-12-07
