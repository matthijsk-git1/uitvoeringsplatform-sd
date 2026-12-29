# GC-276: De beheerder zet een controle aan

- Regel: R-078; R-028 en R-029 van wmo-aanvraag
- Bron: eigen productregel [P], geen wettelijke regel (R-078). Akkoord van Matthijs op 2026-12-29; ADR-0052, aanvulling 2026-12-29, deel 3.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: in gemeente Heuvelstad staat de controle `toets` uit. De andere twee staan aan. Er zijn drie besluiten van de Wmo aangeboden terwijl de toets uit stond; ze
  wachten nog op vaststellen.
- Verwacht:
  1. Beheerder Lotte wil de toets vanaf 2027-03-01 aanzetten. Vooraf ziet zij dat er dan hoogstens `3` besluiten vervallen.
  2. Zij legt het vast. Vandaag staat de toets nog uit, en vanaf 2027-03-01 staat hij aan.
  3. Een ingangsdag van gisteren weigert het systeem: `dag in het verleden`. De toets aanzetten vanaf een dag waarop hij al aan staat ook: `niets veranderd`.
  4. Beheerder Bram zet de toets intussen aan vanaf vandaag. Lotte heeft de oude stand nog op haar scherm, en legt ook iets vast. Dat weigert het systeem:
     `intussen gewijzigd`. Wat Bram vastlegde, blijft staan.
  5. In de laatste wijzigingen staat wat er gebeurde, met de naam van wie het deed: `Lotte Synthetisch` of `Bram Synthetisch`.
- Toelichting:
  - Lotte ziet een aantal, geen zaken.
  - Er is geen handeling om een controle uit te zetten, en ook geen om een geplande controle in te trekken. Dat vraagt een tweede persoon (R-078).
  - Punt 4 geeft over HTTP een 409; de andere weigeringen een 422.
- Opgesteld door / datum: Claude Code / 2026-12-29
