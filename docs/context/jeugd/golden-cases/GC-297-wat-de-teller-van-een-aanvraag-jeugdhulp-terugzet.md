# GC-297: Wat de teller van een aanvraag jeugdhulp terugzet, en wat niet

- Regel: R-084
- Bron: eigen productregel [P], geen wettelijke regel. ADR-0053, akkoord van Matthijs op 2026-12-30.
- Peildatum: 2027-03-31 (woensdag)
- Gegeven: [A] een aanvraag van 2027-02-08 met een eerste consulent op 2027-02-10.
- Verwacht:
  1. Het besluit, aangeboden op 2027-03-08, wordt op 2027-03-11 teruggestuurd: `voorbereiden`, 20 dagen.
  2. De consulent wijzigt het voorstel na het aanbieden op 2027-03-08, waardoor de aanbieding vervalt: `voorbereiden`, 23 dagen.
  3. Een ander team krijgt de aanvraag op 2027-03-01, nog zonder consulent: `toewijzen`, 30 dagen.
  4. Terwijl het besluit op vaststellen wacht, ontstaat op 2027-03-22 een taak: `taak`, 9 dagen.
  5. Dezelfde taak terwijl de consulent het besluit nog voorbereidt: `voorbereiden`, 49 dagen, want de aanvraag lag al bij de consulent.
  6. Het dossier is gesloten en op 2027-03-29 komt er nog een taak: `taak`, 2 dagen. Zonder die taak ligt de aanvraag in geen stap.
- Toelichting:
  - Een andere consulent in hetzelfde team staat er niet bij: dan blijft de eerste consulent tellen en verandert er niets.
  - Bij 2 is niet bekend op welke dag de aanbieding verviel. De teller loopt dan vanaf het aanbieden.
- Opgesteld door / datum: Claude Code / 2026-12-30
