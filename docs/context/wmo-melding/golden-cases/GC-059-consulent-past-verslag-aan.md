# GC-059: De consulent past het verslag aan

- Regel: D-R05 (correctie), D-R03 (verstrekken), voorlopig; R-005
- Bron: corrigeren: flows stap 5 en B-025 [F voor de aanbeveling]. Nieuwe versie, oude
  versie bewaren en einde onderzoek blijft staan: eigen productregel [P]. Auditregel met
  doel: R-005, ADR-0024 [F]. Auditvorm: K2, K3 en Q2 in
  `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] de eindtoestand van GC-058. Gemeente Vlietdorp, melding `M-1` van persoon
  `P-1`, toegewezen aan `C-15`, status `in behandeling`. Verslag `V-1` versie 1 is op
  2026-10-26 (maandag) verstrekt; daarmee staat bij `M-1`: onderzoek uitgevoerd op
  2026-10-26. Correctieverzoek `CV-1` staat `open`, met een taak van type
  `correctieverzoek`, status `open`, eigenaar `C-15`. Op 2026-10-30 (vrijdag) past
  `C-15` onderwerp `a` aan ("woont samen") en verstrekt het verslag opnieuw aan `P-1`.
- Verwacht:
  - `V-1` versie 2 heeft status `verstrekt`, verstrekt aan `P-1` op 2026-10-30
    (vrijdag), en vermeldt in onderwerp `a` dat `P-1` samenwoont;
  - `V-1` versie 1 bestaat nog, ongewijzigd, met status `vervangen`;
  - `CV-1` heeft status `verwerkt` en verwijst naar `V-1` versie 2;
  - de taak voor `CV-1` heeft status `afgehandeld`;
  - bij `M-1` staat nog: onderzoek uitgevoerd op 2026-10-26 (maandag);
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `corrigeren`,
    objecttype `verslag`, object `V-1`, actor `C-15`, doel `onderzoek`.
- Toelichting:
  - [P] Een correctie maakt een nieuwe versie; de oude blijft bewaard. Zo is te zien wat
    de inwoner eerst kreeg en wat er veranderde. Hoe lang oude versies bewaard blijven,
    valt onder de bewaartermijn van het dossier (zie GC-069 en
    `twijfels-briefing-d.md`).
  - [P] Het einde van het onderzoek blijft 2026-10-26. Het onderzoek was toen
    uitgevoerd; een latere correctie maakt dat niet ongedaan. Anders zou elke correctie
    een tijdig onderzoek alsnog te laat kunnen maken, of omgekeerd.
  - [P] Een reactie op versie 1 geldt niet voor versie 2 (zie GC-057).
  - Eén handeling: aanpassen, opnieuw verstrekken en het verzoek afhandelen gebeuren
    samen. Daarom één auditregel.
  - Datum: 2026-10-30 is dag 32 na de melding.
- Opgesteld door / datum: Matthijs / 2026-10-23
