# V-15: De consulent ziet wat er veranderde in versie 2 van het verslag

- Regel: R-017 (correctie van het verslag), voorlopig; R-005
- Bron: per versie vanaf 2 per onderwerp a tot en met g of het veranderde, bij een verandering de
  hele onderwerpen van beide versies, geen verschil per woord; alleen de consulent aan wie de
  melding is toegewezen; elke opvraging een auditregel `raadplegen` op het verslag: R-017,
  productkeuze [P] (#273, het lo-fi voorstel in het issue, akkoord van Matthijs op 2026-12-04).
  Doel `onderzoek`: R-005 [P]; auditregel met doel: ADR-0024 [F]. De zeven onderwerpen: B-001
  art. 2.3.2 lid 4 [F].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] de eindtoestand van GC-059. Gemeente Vlietdorp, melding `M-1` van persoon
  `P-1`, toegewezen aan `C-15`, status `in behandeling`. Verslag `V-1` versie 1 is op
  2026-10-26 (maandag) verstrekt, met in onderwerp `a` "woont alleen"; versie 2 is op
  2026-10-30 (vrijdag) verstrekt na correctieverzoek `CV-1`, met in onderwerp `a` "woont
  samen". De onderwerpen `b` tot en met `g` zijn in beide versies gelijk. `C-15` vraagt op wat
  er veranderde in versie 2.
- Verwacht:
  - het antwoord noemt versie 2 en als vorige versie 1;
  - onderwerp `a` heeft stand `gewijzigd`, met wat er in versie 1 stond ("woont alleen") en
    wat er in versie 2 staat ("woont samen"), elk met inhoud, reden van niet van toepassing en
    herkomst;
  - de onderwerpen `b` tot en met `g` hebben stand `ongewijzigd`, met alleen de letter en geen
    inhoud;
  - `V-1` versie 1 en versie 2 zijn ongewijzigd;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling `raadplegen`,
    objecttype `verslag`, object `V-1`, actor `C-15`, doel `onderzoek`.
- Toelichting:
  - Een vervangen versie lezen is een raadpleging; daarom elke opvraging een auditregel, ook
    bij een tweede keer.
  - Een onderwerp dat gelijk bleef, geeft geen inhoud; het antwoord heeft een vaste
    veldenlijst met een test erop (ADR-0024 P6, `velden-onderzoek.test.ts`).
  - Gebouwd [F]: `VersieVerschillenInzien` (`versie-verschillen.ts`) en de route
    `GET /meldingen/:id/verslag/versies/:versie/verschillen`. Getoetst in de unittests van de
    verschillen ("per onderwerp a tot en met g: gewijzigd met wat er stond en wat er kwam,
    ongewijzigd alleen de letter", "elke keer openen is één auditregel raadplegen op het
    verslag") en in `correctie.integratie.test.ts` ("fatima: versie 2 tegen versie 1, alleen
    onderwerp a veranderd").
  - Scenario: "De consulent ziet wat er veranderde in de nieuwe versie" in
    `docs/ontwerp/concept-specificaties/verslag-versies.feature`.
- Opgesteld door / datum: voorstel, nog niet beoordeeld
