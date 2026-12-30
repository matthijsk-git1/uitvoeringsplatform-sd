# GC-251: Een gemeente inrichten uit een bestand

- Regel: R-050
- Bron: eigen productregel [P], geen wettelijke regel. Akkoord van Matthijs op 2026-12-25 (AUD-050); ADR-0051, aanvulling 2026-12-25.
- Peildatum: 2026-12-28 (maandag)
- Gegeven: de verzonnen gemeente Polderveen is al ingericht, met twee aanbieders: Aanbieder Een en Aanbieder Drie. Er komt een nieuw bestand:
  - De gemeentecode in berichten aan aanbieders is een andere: eerst `9998`, nu `9997`.
  - Er is een aanbieder bij gekomen, met AGB-code 00000012.
  - Aanbieder Drie staat er niet meer in. De rest is gelijk.
- Verwacht:
  1. De gemeentecode gaat van `9998` naar `9997`.
  2. `aanbieder-twee` komt erbij, met de naam `Aanbieder Twee`, de AGB-code `00000012` en zonder laatste dag.
  3. `aanbieder-drie` blijft staan, en het verslag noemt hem.
  4. Er verandert verder niets.
- Toelichting:
  - Een bestand haalt nooit iets weg. Aan een aanbieder kunnen lopende toewijzingen hangen, en een onderdeel dat iemand vergat over te nemen, mag niet
    verdwijnen. Stoppen met een aanbieder gaat met een laatste dag (AUD-071).
  - Zonder `--voer-uit` toont het commando dit alleen.
  - Tot 2026-12-28 wijzigde in dit geval de naam van een aanbieder. Die beheert de gemeente nu zelf (R-075), en het bestand laat hem staan (GC-265).
  - Tot 2026-12-29 wijzigde in dit geval ook de toets. Die zet een bestand niet meer uit bij een gemeente die al is ingericht (R-078, GC-277).
- Opgesteld door / datum: Claude Code / 2026-12-25 (gewijzigd op 2026-12-29)
