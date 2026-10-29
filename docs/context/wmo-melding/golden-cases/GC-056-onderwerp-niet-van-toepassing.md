# GC-056: Een onderwerp mag "niet van toepassing" zijn, met een reden

- Regel: D-R02 (sjabloon met zeven onderwerpen), voorlopig; R-005
- Bron: B-001 art. 2.3.2 lid 4 onder d [F]: het college onderzoekt de behoefte aan
  maatregelen ter ondersteuning van de mantelzorger. `niet van toepassing` met reden:
  eigen productregel [P]. Auditregel met doel: R-005, ADR-0024 [F]. Auditvorm: K2, K3 en
  Q2 in `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Verslag `V-1` bij `M-1`, versie 1, heeft
  status `concept`. De onderwerpen `a`, `b`, `c`, `e`, `f` en `g` bevatten inhoud met
  herkomst. Onderwerp `d` staat op `niet van toepassing`, met reden
  `P-1 heeft geen mantelzorger` en herkomst `gesprek 2026-10-19`. Op 2026-10-26
  (maandag) verstrekt `C-15` `V-1` aan `P-1`.
- Verwacht:
  - `V-1` versie 1 heeft status `verstrekt`, verstrekt aan `P-1` op 2026-10-26
    (maandag);
  - onderwerp `d` bevat nog `niet van toepassing`, de reden en de herkomst;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `verstrekken`,
    objecttype `verslag`, object `V-1`, actor `C-15`, doel `onderzoek`.
- Toelichting:
  - Gekozen optie bij open vraag 5 [P], zie GC-055.
  - De reden is verplicht en staat in het verslag dat de inwoner krijgt. Zo kan de
    inwoner zien waarom een onderwerp niet besproken is, en het laten corrigeren als het
    niet klopt (GC-058).
  - `niet van toepassing` betekent: onderzocht, en het speelt niet. Het betekent niet:
    niet aan toegekomen. Dat verschil valt niet te toetsen; het hoort in de
    werkinstructie.
- Opgesteld door / datum: Matthijs / 2026-10-22
