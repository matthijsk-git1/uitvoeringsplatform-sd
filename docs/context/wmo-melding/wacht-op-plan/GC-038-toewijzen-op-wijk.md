# GC-038: Toewijzen op wijk in Vlietdorp

- Regel: C-R01 (verdelen op wijk), C-R04 (verdeelregel vastleggen); voorlopig
- Bron: C-R01 en C-R04 zijn eigen productregel [P]. Toewijzing binnen het team en
  toegang via toewijzing: T3, ADR-0015, ADR-0020 [F]. Auditregel met doel: R-005,
  ADR-0024 [F]. Namen van handelingen: K3 in `besluiten-golden-cases-personen.md`, aangevuld
  (`besluiten-briefing-c.md`, punt 11) [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`. Melding `M-1` van persoon `P-1`
  (Sam Jansen) ligt bij `T-V1`, met status `nieuw`, meldingsdatum 2026-11-02
  (maandag), wijkcode `W-NOORD` en nog geen consulent. Verdeelregel `VR-V1`,
  versie 1, koppelt `W-NOORD` aan `C-15` en `W-ZUID` aan `C-20`. `C-15` en `C-20`
  zijn lid van `T-V1` en allebei beschikbaar op de peildatum. Op de peildatum voert
  het systeem `VR-V1` één keer uit voor `M-1`.
- Verwacht:
  - `M-1` is toegewezen aan `C-15`, en aan niemand anders;
  - `M-1` ligt nog bij `T-V1` en heeft nog status `nieuw`;
  - bij de toewijzing staat vastgelegd: verdeelregel `VR-V1`, versie 1;
  - er is geen taak aangemaakt voor `M-1`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `toewijzen`, objecttype `melding`, object `M-1`, actor de systeemactor, doel
    `werk verdelen`.
- Toelichting:
  - Gekozen optie bij open vraag 1 [P]: een wijk is een code die de gemeente zelf
    beheert. De melding draagt die code al vóór het verdelen. Hoe de code wordt
    bepaald (bijvoorbeeld uit het postcodegebied van het woonadres) toetst deze case
    bewust niet; dat is een eigen case met een eigen raadpleging en doel.
  - [P] Per wijk hoort precies één consulent. Die consulent moet lid zijn van het
    team waar de melding ligt (T3) en beschikbaar zijn; anders vindt de regel niemand
    (zie GC-041).
  - [P] De verdeelregel heeft een versie, zodat achteraf te zien is welke koppeling
    gold op het moment van toewijzen. `VR-V1` en de wijkcodes zijn synthetisch.
  - [P] De eerste automatische toewijzing maakt geen taak. De consulent ziet de
    melding in de eigen werkvoorraad. Een taak `overdracht` hoort alleen bij
    herverdelen en overdragen (GC-044, GC-047).
  - [P] De systeemactor verdeelt, zoals hij ook koppelt (K1). Volgens Q1 heeft de
    systeemactor nu alleen doel `persoon koppelen`; deze case vraagt dat `werk verdelen`
    erbij komt (`besluiten-briefing-c.md`, punt 11).
  - Doel `werk verdelen` en de grondslag ervan: zie `besluiten-briefing-c.md`, punt 8.
  - De wet zegt niets over verdelen; B-001 art. 2.3.2 lid 1 regelt alleen dat het
    college na een melding onderzoekt.
- Opgesteld door / datum:
