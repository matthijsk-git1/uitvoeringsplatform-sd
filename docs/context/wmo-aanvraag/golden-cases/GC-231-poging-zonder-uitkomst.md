# GC-231: Een verzendpoging waarvan de uitkomst niet vaststaat

- Regel: R-033
- Bron: B-002 TR056, OP286 [F]; dat een poging vooraf wordt vastgelegd en bij de zaak te zien is, is een eigen productregel [P] (AUD-044,
  akkoord 2026-12-24).
- Peildatum: 2027-02-15 (maandag)
- Gegeven: [A] gemeente Vlietdorp, zoals in GC-167: bericht `UB-1` met identificatie 41 staat in de wachtrij. De nagebootste keten neemt het om
  11:00 Nederlandse tijd aan. Meteen daarna valt de database van de gemeente weg, dus de verzender kan de uitkomst niet opslaan. Een minuut
  later werkt de database weer.
- Verwacht:
  1. Er staat één poging, met de uitkomst `onbekend`, en één auditregel: `verstrekken aan aanbieder begonnen`.
  2. Vijf minuten later biedt de verzender hetzelfde bericht aan, met dezelfde identificatie. De keten neemt het aan: de tweede poging heeft
     de uitkomst `aangenomen`.
  3. De eerste poging blijft `onbekend`. In de audittrail staat één keer `verstrekken aan aanbieder`.
- Toelichting:
  - Zonder de poging vooraf stond er niets, terwijl de aanbieder het bericht had. De audittrail en de zaak misten dan een verstrekking.
  - De keten keurt een herhaalde identificatie af (TR056). Hoe de echte keten antwoordt op een bericht dat zij al aannam, is een open vraag
    bij R-033.
- Opgesteld door / datum: Claude Code / 2026-12-24
