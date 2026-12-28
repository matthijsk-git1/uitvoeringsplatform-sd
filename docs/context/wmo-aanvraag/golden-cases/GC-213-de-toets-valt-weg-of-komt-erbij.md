# GC-213: De toets valt weg of komt erbij terwijl er een besluit is aangeboden

- Regel: R-028; R-029; R-030
- Bron: eigen productregel [P], besloten door Matthijs op 2026-12-24 (ADR-0037, aanvulling 2026-12-24; AUD-016).
- Peildatum: n.v.t.
- Gegeven: [A] consulent Fatima bood een besluit aan op aanvraag `A-1`. Daarna wijzigt de gemeente of een besluit eerst wordt getoetst.
- Verwacht:
  1. Van `altijd` naar `nooit`, terwijl het besluit op de toets wacht: het gaat niet ongetoetst door. Vaststellen wordt geweigerd met HTTP 409 en
     de reden `inrichting veranderd`. Pas als Fatima opnieuw aanbiedt, is de stand `wacht op vaststellen`.
  2. Van `nooit` naar `altijd`, terwijl het besluit op vaststellen wacht: goedkeuren wordt geweigerd met dezelfde reden. Na opnieuw aanbieden is de
     stand `wacht op toets`.
  3. Zet de gemeente de instelling terug voordat er opnieuw is aangeboden, dan geldt de aanbieding met haar goedkeuring weer.
- Toelichting:
  - Bij het aanbieden zag Fatima wie er daarna aan zet was. Dat verandert niet zonder dat zij het weet.
  - De stand is afgeleid (ADR-0029): er is geen aparte handeling die een aanbieding laat vervallen of herstelt.
- Opgesteld door / datum: Claude Code / 2026-12-24
