# GC-302: Een consulent begint aan een besluit en maakt het niet af

- Regel: R-087
- Bron: eigen productregel [P], geen wettelijke regel. ADR-0054, akkoord van Matthijs op 2026-12-30.
- Peildatum: 2026-12-30 (woensdag)
- Gegeven: [A] in Vlietdorp staat het tellen aan. Vijf medewerkers hebben de rol consulent. Consulent A opent het scherm "Besluit voorbereiden" en typt een motivering.
  Opslaan lukt niet: de motivering is te lang. A gaat terug naar de motivering, verandert die en sluit het scherm. Consulent B begint die dag ook aan een besluit.
- Verwacht: in de week van maandag 2026-12-28 staan deze aantallen erbij:
  1. geopend, `/meldingen/:id/besluit`: 1 voor A.
  2. begonnen, `besluit`: 2, één voor A en één voor B.
  3. tegengehouden, `besluit`, `motivering te lang`: 1.
  4. gestopt, `besluit`, `motivering`: 1 voor A.
  5. Nergens staat dat het om A en B ging, bij welke zaak, op welke dag of wat de motivering was.
- Toelichting:
  - Opent A het scherm alleen en verandert er niets, dan staat er wel geopend en geen begonnen.
  - Lukt opslaan daarna wel, dan komt er opgeslagen bij en geen gestopt.
- Opgesteld door / datum: Claude Code / 2026-12-30
