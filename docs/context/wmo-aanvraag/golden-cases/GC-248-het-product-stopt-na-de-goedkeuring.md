# GC-248: Het product stopt terwijl een goedgekeurd besluit op vaststellen wacht

- Regel: R-028; R-029; R-030
- Bron: eigen productregel [P], besloten door Matthijs op 2026-12-25 (ADR-0051, aanvulling 2026-12-25; AUD-071). Geen bron regelt hoe een
  gemeente het einde van een contract in haar systeem verwerkt.
- Peildatum: 2027-02-15
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Consulent Fatima bood een besluit aan op aanvraag `A-1`, met ingangsdatum 1 maart 2027. Tara keurde
  het goed. Daarna legt de gemeente vast dat 28 februari 2027 de laatste dag is van het product bij hulp bij het huishouden.
- Verwacht:
  1. Vaststellen wordt geweigerd met HTTP 409 en de reden `product beëindigd`. Er is geen beschikking, geen toewijzing en geen bericht. In de
     audittrail komt één regel `vaststellen en bekendmaken geweigerd` bij.
  2. De stand is `aanbieding vervallen`. De aanvraag staat niet meer in de lijst Besluiten, en Fatima ziet de laatste dag `2027-02-28`.
  3. Fatima biedt hetzelfde concept opnieuw aan: HTTP 422 met de reden `product beëindigd`. Er komt geen nieuwe versie.
  4. Fatima zet de ingangsdatum op `2027-02-28` en biedt opnieuw aan: de stand is `wacht op toets`. Na een nieuwe goedkeuring slaagt vaststellen.
  5. Zet de gemeente de laatste dag daarna een maand eerder, dan verandert er niets aan het besluit: de stand blijft `bekendgemaakt`.
- Toelichting:
  - Op de laatste dag zelf kan hulp nog ingaan.
  - Hulp die al is toegekend, loopt door. De laatste dag gaat alleen over nieuwe besluiten.
- Opgesteld door / datum: Claude Code / 2026-12-25
