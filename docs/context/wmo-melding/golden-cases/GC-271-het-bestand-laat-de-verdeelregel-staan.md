# GC-271: Het inrichtingsbestand laat de verdeelregel van de gemeente staan

- Regel: R-076 en R-050
- Bron: eigen productregel [P], geen wettelijke regel (R-076). Akkoord van Matthijs op 2026-12-28; ADR-0052, aanvulling 2026-12-29.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: in gemeente Polderveen koos de beheerder dat het team `standaard` niet automatisch verdeelt. In het inrichtingsbestand staat voor dat team dat het op
  aantal zaken verdeelt. Het team `oost` heeft nog nooit een verdeelregel gehad; in het bestand verdeelt het op aantal zaken. De leverancier voert het bestand uit.
- Verwacht:
  1. Aan het team `standaard` verandert niets. Het verslag noemt het verschil: nu `geen`, in het bestand `caseload`.
  2. Het team `oost` krijgt zijn eerste verdeelregel. Die heeft geen ingangsdag en geldt vanaf het begin.
  3. Voert de leverancier het bestand uit als noodgeval, dan verdeelt `standaard` vanaf `2027-02-15` weer op aantal zaken.
- Toelichting: een noodgeval vraagt een eigen vlag, zoals bij de ondertekening (GC-259) en het aanbod (GC-265).
- Opgesteld door / datum: Claude Code / 2026-12-29
