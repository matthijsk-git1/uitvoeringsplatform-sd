# GC-234: De teamleider ziet dat een e-mail na 48 uur nog niet weg is

- Regel: R-021, R-008
- Bron: B-007 art. 2:10 lid 1 [F]: binnen 48 uur een kennisgeving. Dat de teamleider ziet dat dit niet lukte, is een eigen productregel [P],
  akkoord van Matthijs op 2026-12-24 (ADR-0031, aanvulling 2026-12-25; AUD-045).
- Peildatum: 2026-11-16 (maandag), 10:00 Nederlandse tijd (09:00 UTC)
- Gegeven: Tara is teamleider van Team Noord. Bij meldingen van dat team staat een bericht in het portaal:
  - `M-1`, in behandeling: toegankelijk op 2026-11-14 om 09:59 Nederlandse tijd; elke poging tot nu toe mislukte;
  - `M-2`, in behandeling: toegankelijk op 2026-11-14 om 10:00 Nederlandse tijd, dus precies 48 uur geleden; elke poging mislukte;
  - `M-3`, afgerond met het besluit: toegankelijk op 2026-11-12 om 11:00 Nederlandse tijd; er is nog geen poging gedaan, want het versturen ligt stil;
  - `M-4`, in behandeling: toegankelijk op 2026-11-12; de e-mail is na twee mislukte pogingen verstuurd;
  - `M-5`, in behandeling: toegankelijk op 2026-11-12; niet verstuurd, omdat de inwoner geen e-mail wil.
- Verwacht:
  1. Boven de teamwerkvoorraad staan de nummers `M-3` en `M-1`, het oudste bericht eerst, en verder niets over het bericht of de inwoner.
  2. `M-2`, `M-4` en `M-5` staan er niet.
  3. Voor `M-3` en voor `M-1` is er precies één auditregel `raadplegen` met doel `termijnen bewaken`, ook al staat `M-1` ook in de lijst.
  4. Lukt de e-mail bij `M-1` alsnog, dan staat bij de volgende keer openen alleen `M-3` er nog.
- Toelichting: het systeem rekent het signaal elke keer opnieuw uit en bewaart er niets van. Het blijft dus staan zolang het speelt en niemand
  hoeft het weg te klikken.
- Opgesteld door / datum: Claude Code / 2026-12-25
