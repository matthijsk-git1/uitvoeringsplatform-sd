# GC-043: Toewijzen verandert de onderzoekstermijn niet

- Regel: R-001 (besluiten B1 en B2); C-R02 voor de toewijzing zelf
- Bron: B-001, Wmo 2015 art. 2.3.2 lid 1 [F]: na een melding voert het college zo
  spoedig mogelijk, maar uiterlijk binnen zes weken, een onderzoek uit. Gelezen in de
  versie geldend van 2026-01-01 t/m 2026-06-30; volgens het wijzigingenoverzicht is
  het artikel sinds 2020-01-01 niet gewijzigd. R-001, besluit B1 [F]: einde = 42
  kalenderdagen na de meldingsdatum, meldingsdatum is dag 0. R-001, besluit B2 en
  B-006 art. 1 lid 1 [F]: weekend- en feestdagverschuiving. C-R02 is eigen
  productregel [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, team `T-V1`. Melding `M-1` van persoon `P-1`
  bereikte Vlietdorp op 2026-11-02 (maandag) en ligt bij `T-V1`, met status `nieuw`
  en nog geen consulent. Het einde van de onderzoekstermijn staat
  op 2026-12-14 (maandag). Verdeelregel `VR-V1`, versie 1, verdeelt op aantal
  zaken; `C-15` is de enige consulent van `T-V1` en beschikbaar. Op 2026-11-16 (maandag) voert het
  systeem `VR-V1` één keer uit voor `M-1`.
- Verwacht:
  - `M-1` is toegewezen aan `C-15`;
  - de meldingsdatum van `M-1` is nog 2026-11-02 (maandag);
  - het einde van de onderzoekstermijn van `M-1` is nog 2026-12-14 (maandag).
- Toelichting:
  - Berekening (B1): 2026-11-02 (maandag) is dag 0. Dag 42 is 2026-12-14 (maandag).
  - Verschuiving (B2): 2026-12-14 is een maandag en geen algemeen erkende feestdag.
    Er schuift niets. De termijn is korter dan twaalf weken, dus de uitzondering van
    B-006 art. 4 onder a speelt niet.
  - De toewijzing valt op dag 14; er resten 28 kalenderdagen.
  - De valkuil die deze test vangt: wie vanaf de toewijzing rekent, komt uit op
    2026-11-16 + 42 = 2026-12-28 (maandag). Dat is fout (R-001).
  - De wet zegt "uiterlijk binnen zes weken"; de vertaling naar 42 kalenderdagen met
    dag 0 is besluit B1, geen letterlijke wettekst.
  - Deze case toetst alleen de termijn. De auditregel van de toewijzing staat in GC-038;
    die hier herhalen maakt de test breekbaar zonder iets toe te voegen.
- Opgesteld door / datum: Matthijs / 2026-10-29; de verdeelregel aangepast door Claude Code / 2026-12-29 (op wijk bestaat niet meer, R-082)
