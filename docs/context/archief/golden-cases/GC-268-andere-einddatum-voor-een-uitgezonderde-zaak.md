# GC-268: Een uitgezonderde zaak krijgt een andere einddatum

- Regel: R-035
- Bron: B-001, Wmo 2015 art. 5.3.4 lid 1 [F]: langer bewaren als dat redelijkerwijs nodig is. B-020 art. 5 lid 1 onder e [F]: niet langer dan nodig. Dat de
  einddatum tussentijds te wijzigen is, is een productregel [P], akkoord van Matthijs op 2026-12-28 (ADR-0041, aanvulling van die dag).
- Peildatum: 2042-03-03 (maandag)
- Gegeven: [A] `M-1` zoals in GC-267, uitgezonderd tot en met 2042-06-30.
- Verwacht:
  1. Tara kiest 2042-04-30 (woensdag) als einddatum, met de reden `De klacht is bijna klaar`. Dat is een nieuw oordeel, met een auditregel `uitzonderen van
     vernietigen`; het eerste oordeel blijft bewaard. Het overzicht toont alleen het laatste.
  2. Op 2042-05-01 (donderdag) staat `M-1` weer op de lijst, met `wacht op controle`, en niet meer in het overzicht. De laatste wijziging is nog 2027-02-15.
  3. De einddatum kan eerder of later worden, maar ligt altijd na vandaag, en er hoort altijd een reden bij: anders een weigering met
     `einddatum niet in de toekomst` of `reden ontbreekt`, met een auditregel.
  4. Wijzigde iemand de uitzondering intussen, of is ze voorbij, dan gaat de wijziging niet door: `uitzondering geldt niet meer`, met een
     auditregel.
  5. Een teamleider van een ander team vindt de zaak niet, met een auditregel. Er is dan geen nieuw oordeel.
- Toelichting: met een latere einddatum blijft een zaak langer zonder dat ze eerst terugkomt op de lijst. De nieuwe reden legt vast waarom. De API
  antwoordt met 422, 409 en 404; dat toetst `vernietigingslijst.controller.test.ts`.
- Opgesteld door / datum: Claude Code / 2026-12-28
