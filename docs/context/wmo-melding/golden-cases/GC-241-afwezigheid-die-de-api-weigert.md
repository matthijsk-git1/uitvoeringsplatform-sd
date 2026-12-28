# GC-241: Twee afwezigheden vallen niet samen, en een consulent buiten het team bestaat hier niet

- Regel: R-009; R-005; R-022
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0027, aanvulling 2026-12-25; AUD-069)
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Tara (`TL-1`) is teamleider van Team Noord (`T-V1`), met `C-15` als consulent. `C-30` is alleen consulent in
  een ander team. `C-15` is afwezig van 2026-11-16 tot en met 2026-11-20. Tara probeert eerst een periode voor `C-15` van 2026-11-20 tot en met
  2026-11-27, en dan een periode voor `C-30`.
- Verwacht:
  1. De eerste poging geeft `422` met de reden `valt samen met een andere afwezigheid`.
  2. De tweede geeft `404`: hetzelfde antwoord als bij een team waar Tara geen teamleider van is.
  3. Er staat niets bij. Elke poging geeft een auditregel `afwezigheid vastleggen geweigerd` op het team `T-V1`, met doel `werk verdelen`.
  4. Een periode die begint op `2026-11-21`, de dag na de vorige, mag wel.
- Toelichting:
  - [P] Zonder overlap is er op elke dag hoogstens één periode, en is dus duidelijk welke laatste dag geldt.
  - De andere fouten in de invoer staan in `apps/api/src/wmo-melding/domain/afwezigheid.test.ts`.
- Opgesteld door / datum: Claude Code / 2026-12-25
