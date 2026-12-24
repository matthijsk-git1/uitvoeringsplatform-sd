# GC-219: Een ingangsdatum met een verkeerd jaartal bij Jeugd

- Regel: R-043
- Bron: B-089, Stb. 2014, 443: de Jeugdwet geldt hiervoor vanaf 2015-01-01 [F]. Dat het systeem een eerdere dag weigert, is een eigen productregel [P]
  (AUD-047).
- Peildatum: 2027-02-09 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp. De jeugdconsulent vult het besluit in en typt als ingangsdatum 0027-01-04 in plaats van 2027-01-04.
- Verwacht:
  1. Opslaan met `0027-01-04` wordt geweigerd (`ingangsdatum voor 2015`). Er komt geen nieuwe versie van het concept, en de uitleg staat
     bij het veld.
  2. Ook `2014-12-31` wordt geweigerd. `2015-01-01` kan wel.
- Toelichting: 2015-01-01 is geen advies over terugwerkende kracht. Het is de vroegste dag waarop een besluit onder deze wet kan ingaan.
  Een dag die kan maar opvalt, noemt het scherm alleen.
- Opgesteld door / datum: Claude Code / 2026-12-24
