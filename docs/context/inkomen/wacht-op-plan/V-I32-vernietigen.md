# V-I32: Het beheer vernietigt een dossier, en een ander dossier houdt zijn draagkracht

- Regel: R-065, R-073; R-036 van archief
- Bron: B-052, 8.1 [F]; B-022 art. 5.3 [F]; B-038 art. 4.2 [F]. Wat er blijft en wie het start: eigen productregel [P].
- Peildatum: 2037-03-24 (dinsdag)
- Gegeven: [A] Het dossier van V-I31 heeft sinds 2037-03-23 een akkoord van Tessa. De inwoner is betaald en er is niets teruggevorderd. Bram is beheerder.
- Verwacht:
  1. Bram start het commando met `--voer-uit`. Het dossier, de betaling en het document zijn weg. Er is een verklaring met het domein `inkomen`, categorie 8.1 en tien jaar, en een auditregel `vernietigen`
     met het doel `bewaartermijn inkomen bewaken`.
  2. Zonder `--voer-uit` verandert er niets. De uitvoer noemt het dossier, en er staat een auditregel `raadplegen`.
  3. Zonder akkoord gaat er niets weg: de reden is `geen akkoord`, met een auditregel `vernietigen geweigerd`.
  4. Kwam de betaling na het akkoord terug, dan is het dossier open en is de reden `niet aan de beurt`. Is er teruggevorderd, dan is de reden `terugvordering`.
  5. Van een dossier met een rij in elke tabel blijven alleen de verklaring, het oordeel en de auditregels.
  6. Twee dossiers van dezelfde inwoner delen een draagkracht van € 374,04; het eerste verbruikte € 105,00. Gaat het eerste weg, dan blijven de periode, die € 374,04 en de verbruikte € 105,00 staan, zonder
     aanvraag, reden of medewerker. Gaat ook het tweede weg, dan is de draagkracht weg, en de inwoner ook.
  7. Twee runs tegelijk geven één verklaring en één auditregel `vernietigen`.
  8. Het document gaat met alle versies uit de bucket van Inkomen. Daarna krijgt de verklaring het tijdstip waarop de objecten weg waren.
- Toelichting:
  - [Q] A2, A4, A6 en P4: zie `open-vragen.md`.
  - Concept, opgesteld door Claude Code voor de eigenaar. Alle personen en nummers zijn verzonnen.
- Opgesteld door / datum: voorstel van Claude Code / 2026-12-27 (nog niet beoordeeld)
