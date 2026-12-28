# GC-247: Een mogelijke dubbele persoon is iemand anders

- Regel: R-006 (koppelen van een persoon; AUD-076)
- Bron: eigen productregel [P]; akkoord van Matthijs op 2026-12-25; ADR-0029, aanvulling 2026-12-25. Dat het college de identiteit van de cliënt
  vaststelt: B-001, art. 2.3.4 lid 1 [F]. Niet meer gegevens dan nodig: B-020, art. 5 lid 1 onder c [F].
- Peildatum: 2026-11-20 (vrijdag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` is toegewezen aan consulent `C-15`. De cliënt is Sam, zonder BSN, van huisnummer 7 met postcode
  0000 ZZ. De gemeente kende al een persoon `P-9` met dezelfde achternaam, geboortedatum en voornamen, op huisnummer 12 met postcode 0000 YY. Daarom
  staat taak `T-1` open, een mogelijke dubbele persoon (GC-021).
  - `C-15` vraagt de vergelijking op;
  - `C-15` legt vast dat het geen dubbele is, met de reden `gegevens verschillen`.
- Verwacht:
  - de vergelijking zegt van de voornamen `gelijk`, en van de postcode en het huisnummer `verschilt`. Van `P-9` staat er verder niets: geen naam, geen
    adres en geen nummer;
  - het opvragen geeft twee auditregels `raadplegen`: op `T-1` en op `P-9`;
  - daarna is `T-1` `afgehandeld` door `C-15` met de reden `gegevens verschillen`, met precies één auditregel `taak afhandelen` op `T-1`. Deze
    reden vergelijkt opnieuw, dus er komt ook een auditregel `raadplegen` op `P-9`;
  - de twee personen blijven twee personen. Er is niets samengevoegd of gewijzigd.
- Toelichting:
  - Had alles overeengestemd, dan zou de reden `gegevens verschillen` geweigerd worden. Dan blijft over dat de identiteit is vastgesteld en het iemand
    anders is.
  - Is het wel dezelfde persoon, dan blijft de taak open. Samenvoegen is niet besloten (ADR-0024 P4).
- Opgesteld door / datum: Claude Code / 2026-12-25
