# GC-057: De inwoner zegt dat het verslag klopt

- Regel: D-R04 (reactie van de inwoner: drie losse antwoorden), voorlopig; R-005
- Bron: drie dingen apart vastleggen (klopt, vraagt aan, eens met de oplossing): flows
  stap 5, eigen productregel [P]. Doel `reageren op eigen zaak`, grondslag B-001 art.
  2.3.2 lid 1 (onderzoek in samenspraak met de cliënt) [F]; nieuw doel,
  `besluiten-briefing-d.md` punt 8 [P]. Auditvorm: K2, K3 en
  Q2 in `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Verslag `V-1` versie 1 is op 2026-10-26
  (maandag) verstrekt aan `P-1`. Er is nog geen reactie op `V-1`. Op 2026-10-28
  (woensdag) geeft `P-1` in het inwonerportaal alleen aan: het verslag klopt.
- Verwacht:
  - bij `V-1` versie 1 staat één reactie van `P-1` met: verslag `klopt`, aanvraag
    `niet opgegeven`, oplossing `niet opgegeven`;
  - er is geen aanvraag ontstaan;
  - `V-1` versie 1 heeft nog status `verstrekt`; `M-1` heeft nog status
    `in behandeling`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `reageren`,
    objecttype `verslag`, object `V-1`, actor `P-1`, doel `reageren op eigen zaak`.
- Toelichting:
  - Gekozen optie bij open vraag 4 [P]: "klopt" betekent alleen dat de weergave klopt.
    Het is geen handtekening, geen aanvraag en geen akkoord met de oplossing.
  - [P] Een reactie hoort bij één versie van het verslag. Komt er een nieuwe versie
    (GC-059), dan geldt deze "klopt" daar niet voor.
  - [P] `niet opgegeven` is iets anders dan `nee`. Wie niets zegt over aanvragen, heeft
    niet afgezien van aanvragen.
  - Datum: 2026-10-28 is twee dagen na verstrekken.
- Opgesteld door / datum: Matthijs / 2026-10-23
