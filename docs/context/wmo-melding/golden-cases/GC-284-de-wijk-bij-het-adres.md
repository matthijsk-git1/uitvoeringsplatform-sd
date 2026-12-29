# GC-284: De wijk hoort bij postcode en huisnummer

- Regel: R-081
- Bron: eigen productregel [P], geen wettelijke regel (R-081). Akkoord van Matthijs op 2026-12-29; ADR-0027, aanvulling 2026-12-29 over de wijk bij het adres.
  De vorm van de tabel: B-108.
- Peildatum: 2026-12-29 (dinsdag)
- Gegeven: gemeente Vlietdorp las de tabel met wijken en adressen in. Daarin ligt 2511 CA nummer 21 in wijk 051801 en nummer 49 in wijk 051802. Verder staat er
  niets in. Er komen vier meldingen binnen bij een team zonder verdeelregel. De cliënt van M-1 woont op 2511 CA 21a, die van M-2 op 2511 CA 49 en die van M-3 op
  1102 DS 550. M-4 heeft geen adres.
- Verwacht:
  1. M-1 krijgt wijkcode `051801`. De letter bij het huisnummer telt niet mee.
  2. M-2 krijgt wijkcode `051802`, ook al is de postcode dezelfde.
  3. M-3 krijgt geen wijkcode, met de uitkomst `adres niet in de tabel`.
  4. M-4 krijgt geen wijkcode, met de uitkomst `geen adres`.
  5. Elke melding krijgt één auditregel `wijk opzoeken` van de systeemactor, met het doel `werk verdelen`.
- Toelichting: het adres hoort bij de cliënt, ook als een ander de melding deed. De wijkcodes zijn verzonnen; de adressen horen bij openbare testpersonen van de BRP.
- Opgesteld door / datum: Claude Code / 2026-12-29
