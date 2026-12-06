# V-KG2: Een bericht van 31 december, de kennisgeving op 1 januari (concept)

- Regel: R-021 (berichten en de kennisgeving); R-008 (ontvangstbevestiging)
- Bron: B-007 art. 2:10 lid 1, en lid 2 vanaf 2027-01-01 (Stb. 2023, 183; inwerkingtreding Stb. 2024, 321, punt 4;
  gelezen 2026-12-05) [F]; B-006 art. 4 onder a [F]; besluit 15, optie b (Matthijs, 2026-12-05) [P]; ADR-0031,
  aanvulling 2026-12-05.
- Peildatum: 2027-01-01 (vrijdag)
- Gegeven: inwoner Kees de Hoop (P-1, `BSN-A`) in gemeente Vlietdorp heeft eerder aangegeven dat hij via het portaal
  bereikbaar is, en als adres voor kennisgevingen kees.dehoop@example.org opgegeven; hij heeft zich niet afgemeld. Hij
  meldt voor zichzelf; de melding (M-1) bereikt het systeem op 2026-12-31 (donderdag) om 23:00 Nederlandse tijd.
  Handeling: `melding indienen`. De mailserver weigert tot 2027-01-01 00:30 Nederlandse tijd; daarna gaat de mail.
- Verwacht:
  1. De ontvangstbevestiging van M-1 staat als bericht voor P-1 in het portaal, toegankelijk op 2026-12-31 om 23:00.
     [P] R-VB1, zoals GC-051
  2. De kennisgeving die op 2027-01-01 om 00:30 uitgaat, noemt wat het bericht is, wat het betekent en de termijn,
     met de datums uit de ontvangstbevestiging van M-1, zoals in V-KG1. [A] Het recht op het moment van de
     kennisgeving; [P] besluit 15, optie b
  3. Was de mail op 2026-12-31 om 23:30 gelukt, dan had ze alleen genoemd dat er een bericht klaarstaat, met de link
     naar het bericht (art. 2:10 lid 1; optie a). [P] ADR-0031, aanvulling 2026-12-05
- Toelichting:
  - Concept, opgesteld door de agent van spoor 8 voor de eigenaar. De golden case schrijft Matthijs.
  - Het product kiest de vorm van de mail op de dag van de kennisgeving in Nederlandse tijd, niet op de dag van het
    bericht. Zo krijgt elke kennisgeving vanaf 2027-01-01 de vorm van lid 2, ook bij een bericht uit 2026.
  - [Q] Vraag 4 voor de juridische toets in ADR-0031 (welk recht geldt voor een kennisgeving op of na 2027-01-01 over
    een bericht uit 2026) blijft open. Verwachting 2 rust op de aanname [A] dat het recht van het moment van de
    kennisgeving geldt; met de vorm van lid 2 voldoet de mail in elk geval ook aan lid 1.
  - Getoetst in `kennisgever.test.ts` ("de peildatum is de dag van de kennisgeving in Nederlandse tijd").
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, spoor 8, 2026-12-05)
