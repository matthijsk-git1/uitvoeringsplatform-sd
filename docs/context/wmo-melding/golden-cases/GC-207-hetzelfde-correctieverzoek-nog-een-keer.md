# GC-207: Hetzelfde correctieverzoek nog een keer verstuurd

- Regel: R-017
- Bron: projectbesluit bij randgeval RG13 in `besluiten-golden-cases-personen.md`; eigen productregel [P], besloten door Matthijs op
  2026-12-24 (ADR-0046).
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp, zoals in GC-058. P-1 vraagt een correctie op verslag V-1 bij melding M-1: "Ik woon samen." De API
  legt correctieverzoek CV-1 vast met een taak voor C-15, maar het antwoord komt niet aan. De tekst staat nog in het veld.
- Verwacht:
  1. P-1 verstuurt dezelfde tekst nog een keer. Hij krijgt de bevestiging van CV-1. Er is nog steeds één verzoek en één taak. Er komt
     één auditregel `correctie vragen herhaald` bij: object V-1, actor P-1, doel `eigen zaak volgen`.
  2. Verandert P-1 eerst de tekst, dan weigert het systeem (`al ontvangen`), met een auditregel `correctie vragen geweigerd` op V-1.
     CV-1 blijft zoals het was. Het portaal zegt dat het vorige verzoek al is ontvangen en dat deze tekst nog niet is verstuurd.
  3. Verstuurt P-1 de nieuwe tekst daarna nog een keer, dan is dat een nieuw verzoek met een eigen taak.
- Toelichting: meer verzoeken bij één verslag mag (R-017). De sleutel onderscheidt een nieuw verzoek van een herhaling.
- Opgesteld door / datum: Claude Code / 2026-12-24
