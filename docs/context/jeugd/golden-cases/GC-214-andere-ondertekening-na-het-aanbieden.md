# GC-214: De gemeente wijzigt de ondertekening terwijl een besluit over jeugdhulp wacht

- Regel: R-043
- Bron: eigen productregel [P], besloten door Matthijs op 2026-12-24 (ADR-0037, aanvulling 2026-12-24; AUD-016); B-007 art. 10:3 en 10:10 [F]
  als achtergrond.
- Peildatum: n.v.t.
- Gegeven: [A] gemeente Vlietdorp. Jeugdconsulent Jasmijn bood een besluit aan op aanvraag `JA-1`. Daarna wijzigt de gemeente wie er ondertekent:
  het afdelingshoofd Jeugd, op grond van het Mandaatbesluit 2027 (synthetisch).
- Verwacht:
  1. Vaststellen wordt geweigerd met HTTP 409 en de reden `inrichting veranderd`. Er is geen besluit en geen bericht, en er is één auditregel
     `vaststellen en bekendmaken geweigerd`. De aanvraag staat niet meer in de lijst van de jeugdbesluitvormer.
  2. De stand is weer `concept`, en Jasmijn heeft de taak `besluit opnieuw aanbieden`.
  3. Jasmijn biedt dezelfde inhoud opnieuw aan. Die wordt een nieuwe versie van het concept, de stand is `wacht op vaststellen` en de taak is weg.
     Vaststellen slaagt, en het besluit noemt `afdelingshoofd Jeugd`.
- Toelichting:
  - Jeugd kent geen toets vóór het vaststellen, dus het gaat hier alleen om de ondertekening.
- Opgesteld door / datum: Claude Code / 2026-12-24
