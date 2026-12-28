# GC-249: De aanbieder stopt terwijl een besluit over jeugdhulp wacht

- Regel: R-043
- Bron: eigen productregel [P], besloten door Matthijs op 2026-12-25 (ADR-0051, aanvulling 2026-12-25; AUD-071). Geen bron regelt hoe een
  gemeente het einde van een contract in haar systeem verwerkt.
- Peildatum: 2027-03-15, en daarna 2027-04-01
- Gegeven: [A] gemeente Vlietdorp. Jeugdconsulent Jasmijn bood een besluit aan op aanvraag `JA-1`, met Aanbieder A en ingangsdatum 1 april 2027. Daarna
  legt de gemeente vast dat 31 maart 2027 de laatste dag van Aanbieder A is. Aanbieder B gaat door.
- Verwacht:
  1. Vaststellen wordt geweigerd met HTTP 409 en de reden `product beëindigd`. Er is geen besluit en geen bericht, en er is één auditregel
     `vaststellen en bekendmaken geweigerd`. De aanvraag staat niet meer in de lijst van de jeugdbesluitvormer.
  2. De stand is weer `concept`, en Jasmijn heeft de taak `besluit opnieuw aanbieden`. In haar lijst staat bij Aanbieder A de laatste dag `2027-03-31`.
  3. Jasmijn biedt hetzelfde concept opnieuw aan: HTTP 422 met de reden `product beëindigd`.
  4. Jasmijn kiest `aanbieder-b` en biedt opnieuw aan: de stand is `wacht op vaststellen` en de taak is weg.
  5. Op `2027-04-01` is Aanbieder A bij een ander concept niet meer te kiezen: HTTP 422 met de reden `onbekende aanbieder`.
- Toelichting:
  - Vóór dit besluit kon de gemeente een aanbieder alleen weghalen. Vaststellen gaf dan een fout van het systeem in plaats van een melding.
  - Een concept waarin Aanbieder A al staat, houdt die keuze: de ingangsdatum kan vóór de laatste dag liggen.
- Opgesteld door / datum: Claude Code / 2026-12-25
