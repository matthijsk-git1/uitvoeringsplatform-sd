# GC-217: Hetzelfde persoonlijk plan nog een keer verstuurd

- Regel: R-020
- Bron: projectbesluit bij randgeval RG13 in `besluiten-golden-cases-personen.md`; eigen productregel [P], besloten door Matthijs op
  2026-12-24 (ADR-0046). Een document kan door Object Lock niet weg: ADR-0030.
- Peildatum: 2026-12-02 (woensdag)
- Gegeven: [A] gemeente Vlietdorp, zoals in GC-037. P-1 verstuurt op 2026-12-01 om 09:00 UTC een persoonlijk plan bij de eigen melding
  M-1. De API legt document DOC-1 vast, maar het antwoord komt niet op tijd (504). Het bestand is nog gekozen.
- Verwacht:
  1. P-1 kiest op 2026-12-02 nog een keer "Plan versturen". Het antwoord is dat van de eerste keer: document `DOC-1`, ontvangen op
     `2026-12-01T09:00:00.000Z`. Er is nog steeds één plan, en het bestand gaat niet opnieuw naar de objectopslag. Er komt één
     auditregel `toevoegen herhaald` bij: object DOC-1, actor `P-1`, doel `persoonlijk plan indienen`.
  2. Kiest P-1 eerst een ander bestand, dan weigert het systeem (`al ontvangen`), met een auditregel `toevoegen geweigerd` op DOC-1. Er
     wordt niets opgeslagen. Het portaal zegt dat het vorige plan al is ontvangen en dat dit bestand nog niet is verstuurd.
  3. Verstuurt P-1 daarna bewust nog een plan, dan is dat een nieuwe inzending met een eigen document: `DOC-2`.
- Toelichting: een inwoner mag meer dan één plan indienen, en een plan wordt nooit geweigerd om de datum (R-VB3). De sleutel houdt alleen
  een herhaling van dezelfde inzending tegen. Loopt de eerste poging nog als de tweede binnenkomt, dan vindt de tweede DOC-1 onder de lock.
- Opgesteld door / datum: Claude Code / 2026-12-24
