# GC-208: Hetzelfde document nog een keer toegevoegd

- Regel: R-018
- Bron: projectbesluit bij randgeval RG13 in `besluiten-golden-cases-personen.md`; eigen productregel [P], besloten door Matthijs op
  2026-12-24 (ADR-0046). Een document kan door Object Lock niet weg: ADR-0030.
- Peildatum: 2026-10-19 (maandag)
- Gegeven: [A] gemeente Vlietdorp, zoals in GC-067. C-15 voegt een offerte voor een traplift toe aan melding M-1. De API legt document
  DOC-1 vast, maar het antwoord komt niet op tijd (504). Het formulier is nog ingevuld.
- Verwacht:
  1. C-15 kiest nog een keer voor toevoegen. Het antwoord is DOC-1, zoals het nu is. Er is nog steeds één document bij `M-1`, en de
     inhoud gaat niet opnieuw naar de objectopslag. Er komt één auditregel `toevoegen herhaald` bij: object DOC-1, actor C-15, doel
     `onderzoek`.
  2. Kiest C-15 eerst een ander bestand, een andere soort of herkomst, of een andere omschrijving, dan weigert het systeem
     (`al ontvangen`), met een auditregel `toevoegen geweigerd` op DOC-1. Er wordt niets opgeslagen. De werkplek zegt dat het vorige
     document er al staat en dat dit document nog niet is toegevoegd.
  3. Is M-1 intussen aan een ander toegewezen, dan is het antwoord `404`, ook voor een herhaling.
- Toelichting: loopt de eerste poging nog als de tweede binnenkomt, dan wacht de tweede bij het opslaan op de eerste en vindt ze DOC-1.
  Er kan dan wel een los object in de opslag achterblijven, zoals bij elke mislukte poging (ADR-0030).
- Opgesteld door / datum: Claude Code / 2026-12-24
