# GC-051: Bevestiging in het portaal met een kennisgeving per e-mail

- Regel: R-VB1 (ontvangstbevestiging)
- Bron: B-006 art. 4 onder a; B-007 art. 2:8 en 2:10 lid 1; eigen productregel [P] R-VB1 (vraag 3).
- Peildatum: 2026-10-21 (woensdag)
- Gegeven: inwoner Kees de Hoop (P-1, `BSN-A`) is ingelogd in het portaal van gemeente Vlietdorp. Hij meldt voor zichzelf dat hij door zijn beperking het huishouden niet meer rondkrijgt en hulp van de gemeente nodig heeft. De melding (M-1) bereikt het systeem van Vlietdorp op 2026-11-20 (vrijdag) om 14:00 Nederlandse tijd. P-1 heeft in het portaal aangegeven dat hij via het portaal bereikbaar is. Hij heeft als adres voor kennisgevingen kees.dehoop@example.org opgegeven en zich niet afgemeld voor kennisgevingen. Handeling: `melding indienen`.
- Verwacht:
  1. De ontvangstbevestiging van M-1 staat als bericht voor P-1 in het portaal. Eigen productregel [P] R-VB1 (vraag 3)
  2. Binnen 48 klokuren nadat de bevestiging in het portaal toegankelijk is geworden, krijgt P-1 op kees.dehoop@example.org een e-mail dat er een bericht klaarstaat. [F] B-007 art. 2:10 lid 1, gegeven verwachting 1; het e-mailadres volgt uit het Gegeven
- Toelichting:
  - Gesplitst uit GC-027 (daar verwachting 8 en 9). Deze case wacht op een plan en een ADR voor berichten en het mailkanaal.
  - Verwachting 2: de 48 uur zijn klokuren en lopen door het weekend heen. De Algemene termijnenwet geldt niet voor termijnen in uren (B-006 art. 4 onder a). Wordt de bevestiging op 2026-11-20 (vrijdag) om 14:00 toegankelijk, dan moet de kennisgeving uiterlijk op 2026-11-22 (zondag) om 14:00 verstuurd zijn, niet op maandag. Voor art. 2:10 is een wijziging per 2027-01-01 (vrijdag) aangekondigd; deze case valt in 2026.
- Opgesteld door / datum: Matthijs / 2026-10-21 (gesplitst uit GC-027 op 2026-10-22)
