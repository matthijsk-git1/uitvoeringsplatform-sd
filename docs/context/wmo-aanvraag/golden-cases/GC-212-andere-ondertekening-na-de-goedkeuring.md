# GC-212: De gemeente wijzigt de ondertekening na de goedkeuring: vaststellen kan niet meer

- Regel: R-028; R-029; R-030
- Bron: eigen productregel [P], besloten door Matthijs op 2026-12-24 (ADR-0037, aanvulling 2026-12-24; AUD-016); B-007 art. 10:3 en 10:10 [F]
  als achtergrond: een besluit krachtens mandaat vermeldt namens wie het is genomen.
- Peildatum: n.v.t.
- Gegeven: [A] gemeente Vlietdorp, toets `altijd`. Consulent Fatima bood een besluit aan op aanvraag `A-1` en Tara keurde het goed. Op dat moment
  ondertekende de `teammanager Wmo` op grond van het Mandaatbesluit 2026 (synthetisch). Daarna wijzigt de gemeente de instelling: het
  afdelingshoofd ondertekent, op grond van het Mandaatbesluit 2027 (synthetisch).
- Verwacht:
  1. Vaststellen wordt geweigerd met HTTP 409 en de reden `inrichting veranderd`. Er is geen beschikking, geen bericht, geen toewijzing en geen
     bericht aan de aanbieder. In de audittrail komt één regel `vaststellen en bekendmaken geweigerd` bij.
  2. De stand is `aanbieding vervallen`. De aanvraag staat niet meer in de lijst Besluiten.
  3. Fatima biedt opnieuw aan, met dezelfde tekst: de stand is `wacht op toets`, en de eerdere goedkeuring telt niet mee. Na een nieuwe
     goedkeuring slaagt vaststellen. De beschikking noemt `afdelingshoofd` en het nieuwe mandaatbesluit.
- Toelichting:
  - Vóór dit besluit slaagde stap 1, met een ondertekening die de toetser nooit had gezien.
  - Een vastgesteld besluit verandert niet meer mee.
- Opgesteld door / datum: Claude Code / 2026-12-24
