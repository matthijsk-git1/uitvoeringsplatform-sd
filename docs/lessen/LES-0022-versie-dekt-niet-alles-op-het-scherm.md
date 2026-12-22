# LES-0022 · De versie dekte niet alles wat op het scherm stond

- Context: API en werkplek, besluit van Jeugd vaststellen (R-043)
- Categorie: ontbrekende-test
- Herhaling van: nee
- Status: voorstel

## Wat ging er mis

De jeugdbesluitvormer leest het concept en de beoordeling, maar stuurde bij het vaststellen alleen de versie van het concept mee.
Veranderde de consulent intussen de beoordeling en bood hij hetzelfde concept opnieuw aan, dan lukte het vaststellen op een
beoordeling die de besluitvormer niet had gelezen.

## Hoe ontdekt

Bevinding van Codex op PR #532, nagespeeld met een test op de use case.

## Oorzaak

Een nieuwe beoordeling trekt de aanbieding in, en de tests keken alleen naar dat moment. De stap erna, opnieuw aanbieden zonder
nieuw concept, ontbrak.

## Oplossing

De API geeft ook `beoordelingsversie` en vergelijkt haar onder de lock. Klopt ze niet, dan 409 met de reden `beoordeling veranderd`;
de werkplek haalt het besluit opnieuw op en vraagt om het te lezen.

## Les

Neem bij een besluit de versie mee van elk stuk waarop het steunt en dat een ander kan veranderen. Test ook de weg terug:
veranderd en opnieuw aangeboden.

## Borging

- `besluitroute.test.ts` (use case), `jeugd-werkplek.controller.test.ts` (route) en `Jeugdbesluit.test.tsx` (scherm).
