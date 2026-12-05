# GC-070: Een kennisgeving in 2027 ontsluit het bericht (concept)

- Regel: R-021 (berichten en de kennisgeving); R-VB1 (ontvangstbevestiging)
- Bron: B-007 art. 2:10 lid 1, en lid 2 vanaf 2027-01-01 (Stb. 2023, 183; inwerkingtreding Stb. 2024, 321, punt 4;
  gelezen 2026-12-05) [F]; B-006 art. 4 onder a [F]; de link naar het bericht zelf als manier van ontsluiten: besluit
  15, optie a (Matthijs, 2026-12-05) [P]; ADR-0031, aanvulling 2026-12-05.
- Peildatum: 2027-01-08 (vrijdag)
- Gegeven: inwoner Kees de Hoop (P-1, `BSN-A`) is ingelogd in het portaal van gemeente Vlietdorp. Hij heeft eerder
  aangegeven dat hij via het portaal bereikbaar is, en als adres voor kennisgevingen kees.dehoop@example.org
  opgegeven; hij heeft zich niet afgemeld. Hij meldt voor zichzelf dat hij hulp nodig heeft bij het huishouden. De
  melding (M-1) bereikt het systeem van Vlietdorp op 2027-01-08 (vrijdag) om 10:00 Nederlandse tijd. Handeling:
  `melding indienen`. Daarna logt hij uit.
- Verwacht:
  1. De ontvangstbevestiging van M-1 staat als bericht voor P-1 in het portaal, toegankelijk op 2027-01-08 om 10:00.
     Eigen productregel [P] R-VB1, zoals GC-051
  2. Uiterlijk op 2027-01-10 (zondag) om 10:00 krijgt P-1 op kees.dehoop@example.org een e-mail dat er een bericht
     klaarstaat. [F] B-007 art. 2:10 lid 1; B-006 art. 4 onder a (de 48 uur lopen door het weekend)
  3. De e-mail bevat een link. Opent P-1 die en logt hij in, dan ziet hij de ontvangstbevestiging van M-1, niet eerst
     een lijst of "mijn zaken". [F] B-007 art. 2:10 lid 2 (het bericht ontsluiten); [P] besluit 15, optie a
  4. De e-mail noemt de gemeente, maar geen hulpvraag, naam, kenmerk van M-1 of datum. [P] ADR-0031
- Toelichting:
  - Concept, opgesteld door de agent van spoor 8 voor de eigenaar. De golden case schrijft Matthijs.
  - Verwachting 3 hangt af van de juridische toets (besluit 15). Zegt die dat een link na inloggen niet
    "ontsluiten" is, dan geldt optie b (ADR-0031, aanvulling 2026-12-05) en wordt verwachting 3: de e-mail noemt dat
    het een bevestiging van de ontvangst van een melding voor ondersteuning is, dat het onderzoek uiterlijk op de
    datum uit de bevestiging klaar is, en dat P-1 een persoonlijk plan kan indienen, in elk geval tot en met de datum
    uit de bevestiging. Verwachting 4 vervalt dan voor die datums.
  - [Q] Lid 2 laat twee lezingen toe: geldt "vermeldt, voor zover van toepassing, de termijn" ook als de
    kennisgeving het bericht ontsluit? Zo ja, dan noemt de e-mail ook bij optie a het einde van de plangelegenheid.
    Vraag 2 voor de juridische toets in ADR-0031.
  - Verwachting 3 is nu alleen gebouwd voor wie al is ingelogd: wie de link zonder sessie opent, komt na het inloggen
    op "mijn zaken". Het landen op het bericht wacht op akkoord op het voorstel in ADR-0031 (V1 of V2).
  - Ook in 2026 gaat de link al naar het bericht zelf [P]; GC-051 (in 2026) blijft kloppen, want die toetst alleen
    lid 1.
  - De peildatum valt na 2027-01-01 en art. 2.3.2 Wmo en art. 2:10 lid 1 veranderen per die datum niet
    (`wetswijzigingen-2027-01-01.md`).
- Opgesteld door / datum: agent (spoor 8, concept) / 2026-12-05; nog te beoordelen door Matthijs
