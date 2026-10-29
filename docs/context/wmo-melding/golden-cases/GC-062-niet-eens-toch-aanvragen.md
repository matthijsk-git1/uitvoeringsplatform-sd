# GC-062: Niet eens met de oplossing, en toch aanvragen

- Regel: D-R04 (reactie van de inwoner: drie losse antwoorden), voorlopig; R-005
- Bron: een aanvraag kan pas na het onderzoek, of als het onderzoek niet binnen de
  termijn is uitgevoerd: B-001 art. 2.3.2 lid 9 [F]. "Eens" is geen voorwaarde om aan te
  vragen: flows stap 5, eigen productregel [P]. Doel `reageren op eigen zaak`, grondslag B-001 art. 2.3.2 lid 1
  [F]; nieuw doel, `besluiten-briefing-d.md` punt 8 [P].
  Auditvorm: K2, K3 en Q2 in `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Verslag `V-1` versie 1 is op 2026-10-26
  (maandag) verstrekt; bij `M-1` staat: onderzoek uitgevoerd op 2026-10-26. Op
  2026-10-28 (woensdag) geeft `P-1` in het inwonerportaal aan: het verslag klopt, ik ben
  het niet eens met de oplossing, en ik wil aanvragen.
- Verwacht:
  - bij `V-1` versie 1 staat één reactie van `P-1` met: verslag `klopt`, oplossing
    `niet eens`, aanvraag `wil aanvragen`;
  - de handeling `aanvragen` is voor `P-1` beschikbaar bij `M-1`;
  - er is nog geen aanvraag ontstaan;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `reageren`,
    objecttype `verslag`, object `V-1`, actor `P-1`, doel `reageren op eigen zaak`.
- Toelichting:
  - Lid 9 regelt alleen dat het onderzoek eerst moet zijn uitgevoerd. Over instemming
    zegt de wet niets. De inwoner die het niet eens is, moet juist kunnen aanvragen,
    zodat er een besluit komt waartegen hij bezwaar kan maken.
  - [P] "wil aanvragen" is een wens, geen aanvraag. De aanvraag zelf, en wat er dan
    precies gebeurt, staat in briefing E.
  - Gekozen optie bij open vraag 1 [P]: het onderzoek is uitgevoerd op de dag van
    verstrekken (2026-10-26). Daarom is `aanvragen` beschikbaar.
- Opgesteld door / datum: Matthijs / 2026-10-23
