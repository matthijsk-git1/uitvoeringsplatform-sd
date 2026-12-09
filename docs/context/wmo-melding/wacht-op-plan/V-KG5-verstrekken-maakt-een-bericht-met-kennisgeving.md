# V-KG5: Verstrekken maakt een bericht, met een kennisgeving (concept)

- Regel: R-014 (verstrekken), R-021 (berichten en de kennisgeving)
- Bron: B-001 art. 2.3.2 lid 8 en 9 [F]; B-007 art. 2:8, 2:10 lid 1, 2:19 onder b en 2:25 [F]; art. 2:10 lid 2 vanaf
  2027-01-01 (Stb. 2023, 183; Stb. 2024, 321, punt 4) [F]; B-006 art. 4 onder a [F]; voorstel
  `docs/ontwerp/voorstel-bericht-bij-het-verslag.md` [P], akkoord van Matthijs op 2026-12-06 en gebouwd (migratie
  0025); ADR-0031 en ADR-0028, aanvullingen 2026-12-06.
- Peildatum: 2027-01-12 (dinsdag)
- Gegeven: inwoner Kees de Hoop (P-1, `BSN-A`) bij gemeente Vlietdorp. Hij stemde in met berichten via het portaal en
  gaf kees.dehoop@example.org op voor de kennisgeving; hij meldde zich niet af. Melding M-1 (meldingsdatum 2026-12-28,
  maandag) is van P-1 als cliënt en toegewezen aan consulent Fatima (C-15). Het verslag V-1 is volledig en nog niet
  verstrekt. Op dinsdag 2027-01-12 om 11:00 Nederlandse tijd verstrekt C-15 V-1. Handeling: `verstrekken`.
- Verwacht:
  1. V-1 heeft versie 1, verstrekt aan P-1 op 2027-01-12 om 11:00, zoals GC-054. [F] R-014
  2. Voor P-1 staat een bericht van soort `verslag` in het portaal, toegankelijk op 2027-01-12 om 11:00, met een eigen
     willekeurig ID. Het verwijst naar versie 1 van V-1 en bevat geen onderwerpen van het verslag. [F] B-007 art. 2:19
     onder b; [P] voorstel, punt 1
  3. Er is één auditregel `verstrekken` op V-1, actor C-15, doel `onderzoek`; het bericht krijgt geen eigen
     auditregel. [P] voorstel, punt 1, zoals bij de ontvangstbevestiging (R-021)
  4. Uiterlijk op donderdag 2027-01-14 om 11:00 krijgt P-1 op kees.dehoop@example.org een e-mail dat er een bericht
     klaarstaat, met de link naar dat bericht. [F] B-007 art. 2:10 lid 1; [P] ADR-0031 (de link)
  5. De e-mail noemt wat het is ("Het verslag van het onderzoek naar uw situatie"), wat het betekent (het onderzoek is
     uitgevoerd; P-1 kan nu een aanvraag doen; hij kan laten weten of het klopt en om een correctie vragen) en geen
     termijn. Geen inhoud van het verslag, geen hulpvraag, geen naam, geen kenmerk van M-1. [F] B-007 art. 2:10 lid 2;
     B-001 art. 2.3.2 lid 9; [P] de tekst stelt Matthijs vast (vraag 3 en 5 in het voorstel)
  6. Opent P-1 het bericht in het portaal, dan ziet hij "Het verslag van het onderzoek staat klaar", versie 1 van
     2027-01-12, en een link naar het verslag. [P] voorstel, punt 2
- Toelichting:
  - Concept bij het voorstel van 2026-12-06, opgesteld door Claude Code voor de eigenaar. Gedrag dat nog niet is
    gebouwd: de case wacht op het akkoord op het voorstel. De golden case schrijft Matthijs.
  - Verwachting 5 hangt aan de vragen 3 en 5 in het voorstel. Vóór 2027-01-01 noemt de mail alleen dat er een bericht
    klaarstaat, met de link (zoals GC-051).
  - [Q] Of verstrekken in het portaal een bericht is in de zin van art. 2:10 lid 1: vraag 5 voor de juridische toets in
    ADR-0031 (aanvulling 2026-12-06). Eigen lezing: ja.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, voorstel bericht bij het verslag, 2026-12-06)
