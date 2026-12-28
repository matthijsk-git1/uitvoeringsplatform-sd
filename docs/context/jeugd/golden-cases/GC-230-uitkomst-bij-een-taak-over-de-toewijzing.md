# GC-230: Een uitkomst bij het sluiten van een taak over de toewijzing

- Regel: R-045, R-046
- Bron: B-061 OP286 [F]: een afgekeurd bericht geldt als niet verzonden. Dat de consulent vastlegt hoe het is geregeld, is een eigen productregel
  [P] (AUD-028, akkoord 2026-12-24).
- Peildatum: 2027-03-16 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp. De aanbieder keurde de toewijzing af. De consulent heeft de taak `toewijzing: afgekeurd` en verstuurt het
  bericht niet opnieuw.
- Verwacht:
  1. Zonder uitkomst sluit de taak niet (`uitkomst ontbreekt`), en zonder toelichting ook niet (`toelichting ontbreekt`). De taak blijft open.
  2. Met de uitkomst `hulp gaat niet door` en een toelichting sluit de taak. De stand van de toewijzing blijft `afgekeurd`.
  3. Het dossier kan dicht. De uitkomst en de toelichting blijven daarna te lezen.
- Toelichting: zonder uitkomst kon een dossier dicht terwijl nergens stond of het kind hulp kreeg.
- Opgesteld door / datum: Claude Code / 2026-12-24
