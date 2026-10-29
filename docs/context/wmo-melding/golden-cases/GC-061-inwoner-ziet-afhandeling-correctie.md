# GC-061: De inwoner ziet wat er met de correctie gebeurde

- Regel: D-R05 (correctie), D-R06 (inzage door de inwoner), voorlopig; R-005
- Bron: de inwoner ziet wat er met de correctie gebeurde: flows stap 5, eigen
  productregel [P]. Doel `eigen zaak volgen`: R-005, grondslag B-001 art. 5.3.2 [F].
  Auditvorm: K2, K3 en Q2 in `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] de eindtoestand van GC-060. Gemeente Vlietdorp, melding `M-1` van persoon
  `P-1`. Correctieverzoek `CV-1` bij verslag `V-1` versie 1 heeft status
  `niet overgenomen` en bevat de uitleg van `C-15`. Op 2026-11-02 (maandag) opent `P-1`
  in het inwonerportaal `CV-1`.
- Verwacht:
  - het antwoord bevat `CV-1` met de eigen tekst van `P-1`, status `niet overgenomen` en
    de volledige uitleg van `C-15`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`,
    objecttype `correctieverzoek`, object `CV-1`, actor `P-1`, doel `eigen zaak volgen`.
- Toelichting:
  - [P] Alleen een status als "afgehandeld" is te weinig. De inwoner moet de uitleg
    kunnen lezen; dat is de kern van de aanbeveling in B-025.
  - De taak van de consulent is intern en zit niet in het antwoord.
  - Of het systeem de inwoner ook een bericht stuurt, toetst deze case niet.
- Opgesteld door / datum: Matthijs / 2026-10-23
