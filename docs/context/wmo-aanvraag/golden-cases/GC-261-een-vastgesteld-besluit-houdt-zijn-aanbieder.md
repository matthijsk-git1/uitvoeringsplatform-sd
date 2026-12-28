# GC-261: Een vastgesteld besluit dat nog op de post moet, houdt zijn aanbieder

- Regel: R-030; R-031
- Bron: eigen productregel [P], besloten door Matthijs op 2026-12-28 (ADR-0052, aanvulling 2026-12-28); B-007 art. 3:40 [F] als achtergrond: een besluit
  werkt pas na de bekendmaking, dus de toewijzing volgt later.
- Peildatum: n.v.t.
- Gegeven: [A] gemeente Vlietdorp. De cliënt stemde niet in met berichten via het portaal. Het besluit op aanvraag `A-1` is vastgesteld met
  `aanbieder-vlietdorp` en productcode `VH01`, en de stand is `vastgesteld, nog te versturen`. Daarna gaat de voorziening naar `aanbieder-noord`, met code
  `NH01`.
- Verwacht:
  1. De stand blijft `vastgesteld, nog te versturen`. De consulent ziet nog steeds de aanbieder van het vaststellen.
  2. De consulent legt vast dat de brief is verstuurd. De toewijzing en het bericht gaan naar `aanbieder-vlietdorp`, met code `VH01` en AGB-code
     `00000001`.
  3. Was er bij het aanbieden nog niets vastgelegd, omdat dat van vóór migratie 0118 is, dan gaat de toewijzing naar `aanbieder-noord`.
- Toelichting:
  - Geval 3 is het gedrag van vóór dit besluit. Wat er toen gold, is niet bekend, dus vult het systeem niets in.
- Opgesteld door / datum: Claude Code / 2026-12-28
