# GC-266: Een geplande wijziging raakt alleen hulp die daarna ingaat

- Regel: R-028; R-075 van wmo-melding
- Bron: eigen productregel [P], besloten door Matthijs op 2026-12-28 (ADR-0052, tweede aanvulling 2026-12-28). Geen openbare bron zegt welke dag telt.
- Peildatum: 2027-02-15 (maandag)
- Gegeven: gemeente Vlietdorp, toets `altijd`. Consulent Fatima bood twee besluiten aan. Bij aanvraag `A-1` gaat de hulp in op 2027-02-22, bij aanvraag
  `A-2` op 2027-03-15. Aanbieder Vlietdorp levert, met code `VH01`. Daarna plant de beheerder dat Aanbieder Noord vanaf 2027-03-01 levert, met code
  `NH01`.
- Verwacht:
  1. Aan `A-1` verandert niets: de stand blijft `wacht op toets`.
  2. De aanbieding van `A-2` vervalt meteen, niet pas op 1 maart: de stand is `aanbieding vervallen`, met de reden `aanbod veranderd`. Fatima ziet dat
     `aanbieder-noord` levert.
  3. Trekt de beheerder de wijziging in voordat Fatima opnieuw aanbiedt, dan is de stand van `A-2` weer `wacht op toets`.
  4. Zet Fatima de ingangsdatum van een nieuw concept vóór de eerste ingangsdag van een product, dan weigert aanbieden met HTTP 422 en de reden
     `product nog niet ingegaan`.
- Toelichting: het contract geldt voor hulp die onder dat contract begint. De dag van het besluit maakt daarvoor niet uit.
- Opgesteld door / datum: Claude Code / 2026-12-28
