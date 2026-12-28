# GC-216: Zonder vernietigingsregister weigert het herstel in een nieuwe database

- Regel: R-036
- Bron: ST7 [P]; B-052 par. 1.4 [F]: ook kopieën niet meer beschikbaar; ADR-0041, aanvulling 2026-12-24 [P].
- Peildatum: 2042-02-24 (maandag)
- Gegeven: [A] gemeente Vlietdorp, met in het selectiebesluit de categorie 8.1.1 "Wmo-voorziening verstrekt":
  vijftien jaar, grondslag Wmo 2015 art. 5.3.4. Melding `M-1` van Kees de Hoop (`P-1`) is `afgerond`. De laatste
  wijziging is 2027-02-15 (maandag) en de vroegste dag van vernietigen 2042-02-15 (zaterdag). Op 2042-02-17 (maandag)
  gaf Tara akkoord op het vernietigen van `M-1`. Van die dag is er een back-up van Vlietdorp, met `M-1` erin. Op
  2042-02-18 (dinsdag) is `M-1` vernietigd. Op 2042-02-24 zijn de hele database van
  Vlietdorp en het vernietigingsregister weg. De beheerder maakt een nieuwe, lege database, zet de back-up van 2042-02-17
  terug en bevestigt dat de toegang uit de back-up mag gelden.
- Verwacht:
  1. Het herstel weigert met de melding `het vernietigingsregister ontbreekt` en verandert niets: `M-1` bestaat niet in de
     database.
  2. Bevestigt de beheerder ook dat het zonder volledig register mag, dan gaat het herstel door. De auditregel van het
     herstel noemt `zonder volledig vernietigingsregister`.
- Toelichting:
  - Na die bevestiging staat `M-1` er weer: niemand weet dan nog dat ze vernietigd was. Daarom vraagt het herstel het
    uitdrukkelijk en blijft het in de audit staan.
  - Een register van een andere gemeente, van een run die niet is afgerond, of dat een verklaring uit de back-up mist, wordt
    ook geweigerd.
  - De test is een geval in `scripts/ci/test-herstel-register.sh`.
- Opgesteld door / datum: Claude Code / 2026-12-24
