# Wijken en adressen, verzonnen voorbeeld

De vorm is die van het CBS (B-108 in `docs/bronnen/bronregister.md`): per postcode en huisnummer de buurt, de wijk en de gemeente, en per wijk de naam. De
wijken, de namen en de indeling zijn verzonnen. De adressen in Vlietdorp (0518) en Heuvelstad (0363) horen bij de openbare testpersonen van de BRP
(`apps/api/src/personen/adapters/testinwoners.ts`); Polderveen (9998) is de gemeente uit `infra/inrichting/polderveen.json`.

Het echte bestand komt niet in de repository: het is 250 MB, het verandert elk jaar, en iedereen kan het bij het CBS ophalen. Inlezen doet het commando
`wijken` (R-081 in `docs/context/wmo-melding/regels.md`).
