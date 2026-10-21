# GC-045: Herverdelen zonder reden wordt geweigerd

- Regel: C-R05 (herverdelen), voorlopig
- Bron: reden verplicht: briefing "Wat al vastligt" en C-R05, eigen productregel [P].
  Een weigering is altijd `404`, met een auditregel: R-005, ADR-0024 [F]. Geen
  gedeeltelijke wijziging: eigen productregel [P]. Naam `herverdelen geweigerd` naar het
  patroon van K3; doel van een geweigerde poging: Q2 in
  `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. Melding
  `M-1` van persoon `P-1` ligt bij `T-V1`, met status `in behandeling`, en is
  toegewezen aan `C-15`. `C-20` is lid van `T-V1` en beschikbaar. Er is geen taak
  voor `M-1`. `TL-1` herverdeelt `M-1` naar `C-20` zonder reden.
- Verwacht:
  - het antwoord is `404`;
  - `M-1` is nog toegewezen aan `C-15`, en aan niemand anders;
  - `M-1` ligt nog bij `T-V1` en heeft nog status `in behandeling`;
  - er is geen taak voor `M-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `herverdelen geweigerd`, objecttype `melding`, object `M-1`, actor `TL-1`,
    doel `werk verdelen`;
  - er komt geen regel met handeling `herverdelen` bij.
- Toelichting:
  - Gekozen optie bij open vraag 3: zie GC-044. Zonder reden geen herverdeling.
  - De `404` volgt letterlijk R-005: elke weigering is `404`. Ik twijfel of dat hier
    de bedoeling is. De teamleider ziet `M-1` al in de teamwerkvoorraad (T4); `404`
    verbergt hier dus niets, en de gebruiker hoort niet wat er mis is. Mijn advies is
    onderscheid te maken tussen "je mag dit niet" (`404`) en "je invoer klopt niet"
    (bijvoorbeeld `422`, zonder persoonsgegevens in de foutmelding). Zie Besluiten,
    punt 9. Tot dat besluit volgt de case R-005.
  - Er is al een precedent voor dat onderscheid: oppakken van een `afgerond`e melding
    geeft een conflict en geen `404`, omdat de consulent wel toegang heeft (S4 in
    `besluiten-statusmodel.md`). Ook die poging krijgt een regel `oppakken geweigerd`.
  - [P] Eerst controleren, dan pas wijzigen; een weigering laat niets half achter.
- Opgesteld door / datum:
