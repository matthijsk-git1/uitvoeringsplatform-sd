# GC-027: Ontvangstbevestiging bij een melding op vrijdag

- Regel: R-001 (termijnen), R-005 (audit), R-VB1 (ontvangstbevestiging)
- Bron: B-001 art. 2.3.2 lid 1, 2 en 3, art. 2.1.4 lid 5; B-006 art. 1 lid 1, art. 3 lid 1, art. 4 onder a; B-007 art. 2:8, 2:10 lid 1 en 2:20; besluiten B1, B2 en B4; ADR-0024 (R-005); eigen productregel [P] R-VB1 (vraag 3 en 8); nieuw doel `melding ontvangen` (vraag 7)
- Peildatum: 2026-10-21 (woensdag)
- Gegeven: inwoner Sam Jansen (P-1, `BSN-A`) is ingelogd in het portaal van gemeente Vlietdorp. Hij meldt voor zichzelf dat hij door zijn beperking het huishouden niet meer rondkrijgt en hulp van de gemeente nodig heeft. De melding (M-1) bereikt het systeem van Vlietdorp op 2026-11-20 (vrijdag) om 14:00 Nederlandse tijd. P-1 heeft in het portaal aangegeven dat hij via het portaal bereikbaar is. Hij heeft als adres voor kennisgevingen sam.jansen@example.org opgegeven en zich niet afgemeld voor kennisgevingen. Er is geen mantelzorger bekend. Handeling: `melding indienen`.
- Verwacht:
  1. De meldingsdatum van M-1 is 2026-11-20 (vrijdag). [F] B-001 art. 2.3.2 lid 1; B-007 art. 2:20; besluit B4
  2. De uiterste onderzoeksdatum van M-1 is 2027-01-04 (maandag). [F] B-001 art. 2.3.2 lid 1; B-006 art. 1 lid 1 en art. 3 lid 1; besluiten B1 en B2
  3. De wettelijke plangelegenheid voor M-1 loopt tot en met 2026-11-27 (vrijdag). [F] B-001 art. 2.3.2 lid 2; B-006 art. 1 lid 1 (vraag 1: optie A)
  4. Vlietdorp stuurt P-1 een ontvangstbevestiging voor M-1. [F] B-001 art. 2.3.2 lid 1, tweede zin
  5. De ontvangstbevestiging noemt 2027-01-04 (maandag) als uiterste datum van het onderzoek. Eigen productregel [P] R-VB1 (vraag 8)
  6. De ontvangstbevestiging zegt dat P-1 een persoonlijk plan kan indienen, in elk geval tot en met 2026-11-27 (vrijdag). Eigen productregel [P] R-VB1 (vraag 8); de plicht om te informeren is [F] B-001 art. 2.3.2 lid 2
  7. De ontvangstbevestiging wijst P-1 op gratis cliëntondersteuning. Eigen productregel [P] R-VB1 (vraag 8); de plicht zelf is [F] B-001 art. 2.3.2 lid 3 en art. 2.1.4 lid 5
  8. De ontvangstbevestiging staat als bericht voor P-1 in het portaal. Eigen productregel [P] R-VB1 (vraag 3)
  9. Binnen 48 klokuren nadat de bevestiging in het portaal toegankelijk is geworden, krijgt P-1 op sam.jansen@example.org een e-mail dat er een bericht klaarstaat. [F] B-007 art. 2:10 lid 1, gegeven verwachting 8; het e-mailadres volgt uit het Gegeven
  10. De audittrail van Vlietdorp bevat precies één auditregel met handeling: `melding indienen`, objecttype `melding`, object M-1, actor P-1 en doel `melding ontvangen`. [F] R-005 (ADR-0024) voor de plicht; doel `melding ontvangen` is eigen productregel [P] (vraag 7)
- Toelichting:
  - Onderzoek: 2026-11-20 (vrijdag) is dag 0. Plus 42 dagen is 2027-01-01 (vrijdag), Nieuwjaarsdag. Dat schuift door naar 2027-01-02 (zaterdag) en 2027-01-03 (zondag), en eindigt op 2027-01-04 (maandag). Rond deze jaarwisseling is geen dag gelijkgesteld; B-009 stelt in januari alleen 2026-01-02 (vrijdag) gelijk. De termijn is korter dan twaalf weken, dus art. 4 onder a sluit de Algemene termijnenwet niet uit. Na deze datum mag P-1 een aanvraag doen zonder afgerond onderzoek (B-001 art. 2.3.2 lid 9).
  - Plan: dag 0 plus 7 is 2026-11-27 (vrijdag), een gewone werkdag. Er schuift niets. Het is geen uiterste inleverdatum: de wet geeft de inwoner het recht een plan in te dienen "voordat het onderzoek van start gaat", en het college moet hem daar minstens zeven dagen voor geven. Daarom zegt de bevestiging "in elk geval tot en met". Een later plan wordt nooit geweigerd (R-VB3, zie GC-037).
  - "Uiterlijk binnen zes weken" is een maximum; het college moet zo spoedig mogelijk onderzoeken.
  - Verwachting 9: de 48 uur zijn klokuren en lopen door het weekend heen. De Algemene termijnenwet geldt niet voor termijnen in uren (B-006 art. 4 onder a). Wordt de bevestiging op 2026-11-20 (vrijdag) om 14:00 toegankelijk, dan moet de kennisgeving uiterlijk op 2026-11-22 (zondag) om 14:00 verstuurd zijn, niet op maandag. Voor art. 2:10 is een wijziging per 2027-01-01 (vrijdag) aangekondigd; deze case valt in 2026.
  - Verwachting 10 telt alleen regels met Handeling: `melding indienen`. Het versturen van de bevestiging en de kennisgeving zijn andere handelingen en vallen buiten deze case.
- Opgesteld door / datum: Matthijs / 2026-10-21
