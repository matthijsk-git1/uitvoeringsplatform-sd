# GC-206: Dezelfde aanvraag jeugdhulp nog een keer verstuurd

- Regel: R-037, R-039
- Bron: projectbesluit bij randgeval RG13 in `docs/context/wmo-melding/besluiten-golden-cases-personen.md`; de toets van het gezag bij
  elke handeling: B-057, art. 1:245 en 1:253i [F]; eigen productregel [P], besloten door Matthijs op 2026-12-24 (ADR-0046).
- Peildatum: 2027-02-08 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Karolien heeft als enige het gezag over Kyona. Ze vraagt op 8 februari 2027 jeugdhulp aan en stemt
  in met berichten via het portaal. De API legt aanvraag JA-1 vast, maar het antwoord komt niet aan. Het formulier staat nog open.
- Verwacht:
  1. Karolien verstuurt hetzelfde formulier op 9 februari nog een keer. Ze krijgt de ontvangstbevestiging van JA-1, met 8 februari als
     datum van ontvangst. Er is nog steeds één aanvraag en één bericht. De toets van het gezag op 9 februari is vastgelegd bij JA-1, en
     er komt één auditregel `aanvragen herhaald` bij, namens Kyona.
  2. Verandert Karolien eerst de hulpvraag of haar keuze voor berichten, dan weigert het systeem (`al ontvangen`), met een auditregel
     `aanvragen geweigerd` op JA-1. JA-1 blijft zoals ze was.
  3. Zegt de bron intussen dat Karolien geen gezag meer heeft, dan krijgt ze ook de eerste bevestiging niet meer: hetzelfde antwoord als
     bij een aanvraag die niet bestaat.
  4. Gebruikt een andere ouder dezelfde sleutel, dan krijgt die dezelfde weigering als bij 2. De auditregel noemt JA-1 niet.
- Toelichting: heeft Karolien na het aanvragen alsnog ingestemd met berichten (GC-202), dan verandert dat niet wat ze inzond.
- Opgesteld door / datum: Claude Code / 2026-12-24
