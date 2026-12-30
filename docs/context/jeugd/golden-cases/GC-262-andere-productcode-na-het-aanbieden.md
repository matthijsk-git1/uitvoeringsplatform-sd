# GC-262: De gemeente wijzigt de productcode terwijl een besluit over jeugdhulp wacht

- Regel: R-043; R-044
- Bron: eigen productregel [P], besloten door Matthijs op 2026-12-28 (ADR-0052, aanvulling 2026-12-28). Geen openbare bron zegt wat er dan met een
  voorbereid besluit gebeurt.
- Peildatum: n.v.t.
- Gegeven: [A] gemeente Vlietdorp. Jeugdconsulent Jasmijn bood een besluit aan op aanvraag `JA-1`, met Aanbieder A. Daarna wijzigt de gemeente de
  productcode van die aanbieder van `JA01` in `JA02`.
- Verwacht:
  1. Vaststellen wordt geweigerd met HTTP 409 en de reden `aanbod veranderd`. Er is geen besluit en geen bericht, en er is één auditregel
     `vaststellen en bekendmaken geweigerd`. De aanvraag staat niet meer in de lijst van de jeugdbesluitvormer.
  2. De stand is weer `concept`, en Jasmijn heeft de taak `besluit opnieuw aanbieden`.
  3. Jasmijn biedt dezelfde inhoud opnieuw aan en Jamila stelt vast, per post. Daarna wijzigt de code in `JA03`. Bij het versturen gaat de toewijzing uit
     met code `JA02`.
- Toelichting:
  - De aanbieder zelf verandert hier niet: die kiest de consulent, en het besluit noemt hem.
- Opgesteld door / datum: Claude Code / 2026-12-28
