# GC-210: Een late afkeur na een afgehandelde taak geeft weer een taak

- Regel: R-032, R-033
- Bron: B-002, iWmo 3.2 OP286 [F]: een afgekeurd bericht geldt als niet verzonden. Dat een afkeur dan weer een taak geeft: eigen
  productregel [P], besloten door Matthijs op 2026-12-24 (ADR-0038, aanvulling 2026-12-24; AUD-023).
- Peildatum: 2027-02-23 (dinsdag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` is toegewezen aan consulent Fatima en het besluit is op 2027-02-15 (maandag)
  bekendgemaakt, met toewijzingsbericht `UB-1`. Het transport ligt eruit. Op 2027-02-19 (vrijdag) is er daarom een taak
  `retourbericht` met de aanleiding `niet verzonden`, en Fatima handelt haar diezelfde dag af met een reden. Op 2027-02-22 (maandag)
  neemt de keten `UB-1` alsnog aan.
- Verwacht:
  1. Op 2027-02-22 is er geen open taak bij `UB-1`.
  2. Op 2027-02-23 keurt de aanbieder `UB-1` af met retourcode `0001`. Er is dan precies één open taak bij het retourbericht, met
     de aanleiding `afgekeurd`. De afgehandelde taak `niet verzonden` blijft zoals ze was.
  3. Draait de verzender op 2027-02-24 nog een ronde, dan komt er geen taak bij.
- Toelichting:
  - Vanuit de nieuwe taak kan Fatima opnieuw versturen, zoals bij GC-168.
  - Was de taak `niet verzonden` nog open, dan komt er geen tweede naast. Fatima ziet daar de afkeur en kan vanuit die taak opnieuw
    versturen.
- Opgesteld door / datum: Claude Code / 2026-12-24
