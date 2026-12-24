# GC-226: Een zaak met een toekenning die nog loopt, staat niet op de vernietigingslijst

- Regel: R-035
- Bron: B-001, Wmo 2015 art. 5.3.4 lid 1 [F]: langer bewaren als dat redelijkerwijs nodig is voor de taak. Dat een lopende toekenning de zaak van de
  lijst houdt, is een productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0041, aanvulling 2026-12-24; AUD-085).
- Peildatum: 2042-02-17 (maandag)
- Gegeven: [A] gemeente Vlietdorp en melding `M-1` van Kees zoals in GC-181, met Tara als teamleider. De laatste wijziging is 2027-02-15 en de vroegste
  dag van vernietigen 2042-02-15. De voorziening is toegekend tot en met 2047-06-30 (zondag).
- Verwacht:
  1. `M-1` staat niet op de lijst van Tara, en er komt geen auditregel.
  2. Akkoord geven op `M-1` wordt geweigerd met HTTP 409 en de reden `niet op de lijst`, met een auditregel `akkoord op vernietigen geweigerd`. Er is
     geen oordeel.
  3. Op 2047-06-30 staat `M-1` er nog niet op. Op 2047-07-01 wel, met de vroegste dag 2042-02-15 en het einde van de toekenning 2047-06-30.
- Toelichting:
  - De vroegste dag van vernietigen verandert niet: de termijn telt vanaf de laatste wijziging (R-034). Bij Jeugd begint de termijn pas na de
    einddatum (R-046 van jeugd). [Q] Welke van de twee hoort bij de Wmo, is een vraag aan de archiefcollega.
  - Een toekenning van meer dan vijftien jaar zonder één wijziging is zeldzaam, maar vernietigen kan niet terug.
- Opgesteld door / datum: Claude Code / 2026-12-24
