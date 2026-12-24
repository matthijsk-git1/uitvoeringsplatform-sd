# GC-205: Dezelfde melding nog een keer verstuurd

- Regel: R-007, R-008
- Bron: projectbesluit bij randgeval RG13 in `besluiten-golden-cases-personen.md` (hetzelfde verzoek twee keer: één melding); eigen
  productregel [P], besloten door Matthijs op 2026-12-24 (ADR-0046).
- Peildatum: 2026-10-20
- Gegeven: [A] gemeente Vlietdorp. Kees meldt in het portaal voor zichzelf, met een synthetische hulpvraag, en stemt in met berichten
  via het portaal. De API legt melding M-1 vast, maar het antwoord komt niet bij Kees aan. Het formulier staat nog open.
- Verwacht:
  1. Kees verstuurt hetzelfde formulier nog een keer. Hij krijgt de ontvangstbevestiging van M-1, met meldingsdatum 2026-10-20. Er is
     nog steeds één melding en één bericht, en er wordt niet opnieuw verdeeld. Er komt één auditregel `melding indienen herhaald` bij:
     object M-1, actor Kees, doel `melden`.
  2. Verandert Kees eerst de hulpvraag of zijn keuze voor berichten, dan weigert het systeem (`al ontvangen`), met een auditregel
     `melding indienen geweigerd` op M-1. M-1 blijft zoals ze was. Het portaal verwijst naar mijn zaken.
  3. Gebruikt een andere inwoner dezelfde sleutel, dan krijgt die precies dezelfde weigering. De auditregel noemt M-1 niet.
  4. Een nieuw formulier met dezelfde tekst is een nieuwe melding.
- Toelichting: een formulier heeft één sleutel, bij elke poging dezelfde. Zo is een herhaling te onderscheiden van een bewuste tweede
  melding.
- Opgesteld door / datum: Claude Code / 2026-12-24
