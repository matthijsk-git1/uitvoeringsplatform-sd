# GC-260: De gemeente wijzigt de aanbieder na de goedkeuring: vaststellen kan niet meer

- Regel: R-028; R-029; R-030; R-031
- Bron: eigen productregel [P], besloten door Matthijs op 2026-12-28 (ADR-0052, aanvulling 2026-12-28). Geen openbare bron zegt wat er dan met een
  voorbereid besluit gebeurt.
- Peildatum: n.v.t.
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Consulent Fatima bood een besluit aan op aanvraag `A-1` en Tara keurde het goed. Op dat moment
  leverde `Aanbieder Vlietdorp (synthetisch)` de hulp, met productcode `VH01`. Daarna gaat dezelfde voorziening naar `Aanbieder Noord (synthetisch)`, met
  productcode `NH01`.
- Verwacht:
  1. Vaststellen wordt geweigerd met HTTP 409 en de reden `aanbod veranderd`. Er is geen beschikking, geen bericht, geen toewijzing en geen
     bericht aan de aanbieder. In de audittrail komt één regel `vaststellen en bekendmaken geweigerd` bij.
  2. De stand is `aanbieding vervallen`. De aanvraag staat niet meer in de lijst Besluiten. Fatima ziet dat de nieuwe aanbieder nu levert.
  3. Fatima biedt aan vanaf een scherm waarop de oude aanbieder nog stond: HTTP 409 met `aanbod veranderd`, en er is niets aangeboden.
  4. Ze biedt opnieuw aan met de nieuwe aanbieder op het scherm: de stand is `wacht op toets`, en de eerdere goedkeuring telt niet mee. Tara ziet de
     nieuwe aanbieder, en na haar goedkeuring slaagt vaststellen. De toewijzing gaat naar `aanbieder-noord`, met code `NH01`.
- Toelichting:
  - Vóór dit besluit slaagde stap 1, en ging de hulp naar een aanbieder die niemand op het scherm had gezien.
- Opgesteld door / datum: Claude Code / 2026-12-28
