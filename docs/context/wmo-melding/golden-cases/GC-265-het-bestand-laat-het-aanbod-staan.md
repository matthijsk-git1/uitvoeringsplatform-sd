# GC-265: Het inrichtingsbestand laat het aanbod van de gemeente staan

- Regel: R-075 en R-050
- Bron: eigen productregel [P], geen wettelijke regel (R-075). Akkoord van Matthijs op 2026-12-28; ADR-0052, aanvulling 2026-12-28.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: in gemeente Polderveen gaf de beheerder begeleiding vandaag de productcode `PB02`, noemde hij het Wmo-team `Team Zorg`, en laat hij nieuwe
  zaken bij het team `wijkteam` binnenkomen. In het inrichtingsbestand staan code `PB01`, `Team Wmo Polderveen` en het team `standaard`. Het bestand
  noemt ook een voorziening die de gemeente nog niet heeft: `dagbesteding`. De leverancier voert het bestand uit.
- Verwacht:
  1. Aan begeleiding, de naam van het team en het team voor nieuwe zaken verandert niets. Het verslag noemt de drie verschillen, met wat er nu geldt en wat er in
     het bestand staat.
  2. `dagbesteding` komt erbij, met haar product. Dat product heeft geen ingangsdag en geldt vanaf het begin.
  3. Voert de leverancier het bestand uit als noodgeval, dan staat er vanaf `2027-02-15` weer code `PB01`, heet het team weer `Team Wmo Polderveen` en
     komen nieuwe zaken weer bij `standaard` binnen.
- Toelichting: een noodgeval vraagt een eigen vlag, zoals bij de ondertekening (GC-259).
- Opgesteld door / datum: Claude Code / 2026-12-28
