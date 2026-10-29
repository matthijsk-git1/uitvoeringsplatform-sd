# GC-045: Herverdelen zonder reden wordt geweigerd

- Regel: C-R05 (herverdelen), voorlopig
- Bron: reden verplicht: C-R05 (`besluiten-briefing-c.md`, punt 4), eigen productregel [P].
  Een invoerfout is geen weigering van toegang: `422`, als uitzondering op R-005
  (`besluiten-briefing-c.md`, punt 9) [P]. De auditregel blijft: R-005, ADR-0024 [F]. Geen
  gedeeltelijke wijziging: eigen productregel [P]. Naam `herverdelen geweigerd` naar het
  patroon van K3; doel van een geweigerde poging: Q2 in
  `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. Melding
  `M-1` van persoon `P-1` ligt bij `T-V1`, met status `in behandeling`, en is
  toegewezen aan `C-15`. `C-20` is lid van `T-V1` en beschikbaar. Er is geen taak
  voor `M-1`. `TL-1` herverdeelt `M-1` naar `C-20` zonder reden.
- Verwacht:
  - het antwoord is `422`, zonder gegevens van `M-1` of `P-1`;
  - `M-1` is nog toegewezen aan `C-15`, en aan niemand anders;
  - `M-1` ligt nog bij `T-V1` en heeft nog status `in behandeling`;
  - er is geen taak voor `M-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `herverdelen geweigerd`, objecttype `melding`, object `M-1`, actor `TL-1`,
    doel `werk verdelen`;
  - er komt geen regel met handeling `herverdelen` bij.
- Toelichting:
  - Gekozen optie bij open vraag 3: zie GC-044. Zonder reden geen herverdeling.
  - `422` en geen `404`: een invoerfout is geen weigering van toegang
    (`besluiten-briefing-c.md`, punt 9). De teamleider ziet `M-1` al in de
    teamwerkvoorraad (T4); `404` zou hier niets verbergen, en de gebruiker hoort zo wat
    er mis is. "Je mag dit niet" blijft `404` (GC-046, GC-049). De auditregel
    `herverdelen geweigerd` blijft.
  - Er is al een precedent voor dat onderscheid: oppakken van een `afgerond`e melding
    geeft een conflict en geen `404`, omdat de consulent wel toegang heeft (S4 in
    `besluiten-statusmodel.md`). Ook die poging krijgt een regel `oppakken geweigerd`.
  - [P] Eerst controleren, dan pas wijzigen; een weigering laat niets half achter.
- Opgesteld door / datum: Matthijs / 2026-10-29
