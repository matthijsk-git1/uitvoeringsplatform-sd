# GC-047: Werk van een afwezige consulent in één keer overdragen

- Regel: C-R06 (overdragen bij afwezigheid), voorlopig
- Bron: C-R06 is eigen productregel [P]. Nieuwe consulent moet teamlid zijn: T3 [F].
  Overdracht wordt een taak met een eigenaar: `besluiten-briefing-c.md`, punt 5, en ADR-0027 [P]. Auditregel met doel:
  R-005, ADR-0024 [F]. Namen van handelingen: K3 in `besluiten-golden-cases-personen.md`, aangevuld
  (`besluiten-briefing-c.md`, punt 11) [P]. Gemeenten willen het werk van een afwezige in één keer
  overdragen: I-021, I-022 (praktijkwens, lager vertrouwen); dat onderbouwt de
  behoefte, niet de regel.
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`, teamleider `TL-1` van `T-V1`. `C-15`
  is lid van `T-V1` en afwezig van 2026-11-16 (maandag) tot en met 2026-11-20
  (vrijdag). `C-20` is lid van `T-V1` en beschikbaar. Aan `C-15` zijn in `T-V1`
  alleen deze meldingen toegewezen:
  - `M-1` van `P-1`, status `nieuw`;
  - `M-2` van `P-2`, status `in behandeling`;
  - `M-3` van `P-3`, status `afgerond`.

  Er zijn geen taken voor deze meldingen. `TL-1` draagt in één opdracht het werk van
  `C-15` in `T-V1` over aan `C-20`, met reden `afwezig`.
- Verwacht:
  - `M-1` en `M-2` zijn toegewezen aan `C-20`, en aan niemand anders;
  - `M-3` is nog toegewezen aan `C-15`;
  - de statussen zijn ongewijzigd: `M-1` `nieuw`, `M-2` `in behandeling`, `M-3`
    `afgerond`; alle drie liggen nog bij `T-V1`;
  - bij `M-1` en bij `M-2` staat reden `afwezig` vastgelegd;
  - precies twee taken met type `overdracht`, status `open` en eigenaar `C-20`: één
    gekoppeld aan `M-1`, één gekoppeld aan `M-2`; geen taak voor `M-3`;
  - in de audittrail van Vlietdorp komen precies twee regels bij, beide met handeling
    `overdragen`, objecttype `melding`, actor `TL-1` en doel `werk verdelen`: één met
    object `M-1`, één met object `M-2`;
  - er komt geen regel bij met object `M-3`.
- Toelichting:
  - Gekozen optie bij open vraag 4b [P]: alles wat niet `afgerond` is gaat over.
    Waarom niet alleen "wat nu aandacht vraagt": alleen de toegewezen consulent kan
    een melding openen (T3). Wat bij een afwezige blijft liggen, is voor niemand
    bereikbaar, terwijl de termijn doorloopt. "Aandacht vragen" is bovendien nog
    niet gedefinieerd en zou een oordeel vragen over inhoud die de teamleider niet
    ziet (T4).
  - [P] Eén taak en één auditregel per melding, niet één bulktaak. Elke melding gaat
    over een andere inwoner; een verzameltaak zou personen aan elkaar knopen.
  - [P] De opdracht is alles of niets: lukt één melding niet, dan gaat geen enkele
    over. Deze case toetst alleen het geslaagde pad.
  - `M-3` blijft bij `C-15`. Gevolg: `C-15` houdt toegang tot een afgeronde melding.
    Zie `twijfels-briefing-c.md`.
  - Terugkomst van `C-15` staat in GC-048.
- Opgesteld door / datum: Matthijs / 2026-10-29
