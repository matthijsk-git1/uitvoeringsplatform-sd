# ADR-0001: Architectuurstijl: modulaire monoliet met hexagonale grenzen

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs

## Context

Eén bouwer met Claude Code, één domein (Wmo) en een PoC die bewijs moet leveren voor Centric. Microservices voegen nu vooral gedistribueerde complexiteit toe zonder dat schaal of teamautonomie daarom vraagt. [P]

## Besluit

Eén deploybare backend, intern opgedeeld in modules per bounded context. Rond elk domein hexagonale grenzen: de domeinlaag kent geen framework, database of HTTP. Modules praten via expliciete interfaces, niet via elkaars tabellen. Splitsen in services pas als schaal, teamautonomie of wijzigingsfrequentie dat aantoonbaar rechtvaardigt.

## Gevolgen

- Positief: eenvoudig te bouwen, testen en deployen; transacties binnen een proces.
- Negatief: discipline nodig om modulegrenzen te bewaken; een lintregel bewaakt dat de domeinlaag geen framework importeert.
- Omkeerbaarheid: hoog. Een module met een schone grens kan later een eigen service worden.
