# GC-240: Wie de teamleider afwezig meldt, krijgt niets tot en met de laatste dag, en daarna vanzelf weer wel

- Regel: R-009; R-005; R-022
- Bron: eigen productregel [P], akkoord van Matthijs op 2026-12-24 (ADR-0027, aanvulling 2026-12-25; AUD-069). De Wmo regelt niet hoe een
  gemeente het werk verdeelt (R-009).
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, Team Noord (`T-V1`) met een verdeelregel op caseload. Tara (`TL-1`) is teamleider; `C-15` en `C-20` zijn
  consulent. `C-15` heeft de laagste caseload. Tara legt vast dat `C-15` afwezig is vanaf `2026-11-16`, zonder laatste dag. Op 2026-11-16 en
  op 2026-11-30 komt er een melding binnen. Daarna legt Tara als laatste dag 2026-11-30 vast. Er komen er nog twee: op 2026-11-30 en op
  2026-12-01.
- Verwacht:
  1. De eerste twee, `M-1` en `M-2`, gaan naar `C-20`.
  2. De derde, `M-3`, ook: op de laatste dag is `C-15` er nog niet.
  3. De vierde, `M-4`, gaat naar `C-15`. Niemand hoefde daar iets voor te doen.
  4. Tara geeft twee auditregels, `afwezigheid vastleggen` en `afwezigheid wijzigen`, allebei op `medewerker` `C-15` met doel `werk verdelen`.
- Toelichting:
  - Er is geen veld voor een reden. Ziekte is een gegeven over gezondheid, en voor het verdelen is de reden niet nodig (R-009).
  - Wat al op naam van `C-15` stond, blijft daar staan. De teamleider draagt het over als dat nodig is (R-010, GC-047).
  - De scenario's staan in `tests/specificaties/afwezigheid.feature`. GC-102 toetst hetzelfde met een periode als testgegeven.
- Opgesteld door / datum: Claude Code / 2026-12-25
