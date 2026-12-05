# V-10: De laatste reactie op een versie telt, voor de inwoner en voor de consulent

- Regel: R-015 (reageren op het verslag), voorlopig; R-005
- Bron: doel `reageren op eigen zaak`, grondslag B-001 art. 2.3.2 lid 1 (onderzoek in
  samenspraak met de cliënt) [F]. Drie losse antwoorden: R-015, `besluiten-briefing-d.md`
  punt 4 en 8 [P]. Een tweede reactie is een nieuwe rij en de laatste telt; de consulent ziet de
  laatste reactie per versie, de inwoner de eigen laatste reactie: R-015 en ADR-0029 [P].
  Auditvorm: K2, K3 en Q2 in `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Verslag `V-1` versie 1 is op 2026-10-26
  (maandag) verstrekt aan `P-1`. Op 2026-10-28 (woensdag) reageerde `P-1`: verslag
  `klopt niet`. Op 2026-10-29 (donderdag) reageert `P-1` opnieuw, alleen met: verslag `klopt`.
- Verwacht:
  - bij `V-1` versie 1 staan twee reacties van `P-1`; de eerste is ongewijzigd;
  - `P-1` ziet bij het verslag als reactie: verslag `klopt`, oplossing `niet opgegeven`,
    aanvraag `niet opgegeven`;
  - `C-15` ziet bij `V-1` versie 1 als reactie: verslag `klopt`, oplossing `niet opgegeven`,
    aanvraag `niet opgegeven`;
  - in de audittrail van Vlietdorp komt bij de tweede reactie precies één regel bij: handeling
    `reageren`, objecttype `verslag`, object `V-1`, actor `P-1`, doel
    `reageren op eigen zaak`.
- Toelichting:
  - De laatste reactie vervangt de eerste niet: beide blijven bewaard (ADR-0029). Wat de
    oplossing en de aanvraag betreft, telt alleen wat de laatste reactie zegt; een antwoord
    uit een eerdere reactie loopt niet door.
  - GC-057 toetst één reactie; deze case de tweede.
  - Gebouwd [F]: `VerslagReageren` (`verslag-reageren.ts`) voegt elke reactie toe; de
    inwoner leest de laatste reactie op de versie (`eigen-verslag-inzien.ts`,
    `laatsteReactieOp`), de consulent ook, per versie. Getoetst in `application/reageren.test.ts`
    ("een tweede reactie is een nieuwe rij; de laatste telt", voor de consulent) en in
    `verstrekken.integratie.test.ts` ("Kees reageert: 201, de laatste reactie staat bij het
    verslag", voor de inwoner).
  - Scenario: "De laatste reactie telt, voor de inwoner en voor de consulent" in
    `docs/ontwerp/concept-specificaties/reageren-op-het-verslag.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
