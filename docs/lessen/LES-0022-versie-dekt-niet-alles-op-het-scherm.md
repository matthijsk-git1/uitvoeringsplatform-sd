# LES-0022 · De versie dekte niet alles wat op het scherm stond

- Context: API en werkplek, besluit van Jeugd vaststellen (R-043)
- Categorie: ontbrekende-test
- Herhaling van: nee; kwam zelf terug bij de Wmo (2026-12-23, onderaan)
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

## Herhaling, 2026-12-23: de Wmo (#533)

Dezelfde fout zat al langer in de Wmo: goedkeuren en vaststellen stuurden alleen de versie van het concept mee. Werd na het openen of
na de goedkeuring een nieuwe versie van het verslag verstrekt, dan kwam er een beschikking die een verslag noemt dat de toetser en de
besluitvormer niet hadden gelezen. Bij het oplossen voor Jeugd is de fout in de Wmo gezien en als issue gemeld.

De versie op het scherm vergelijken was hier niet genoeg: na opnieuw openen staat de nieuwe versie er wel, met een goedkeuring die over
de oude ging. Daarom legt de aanbieding zelf de versie van het verslag vast, en telt een goedkeuring alleen op die versie (ADR-0037,
aanvulling 2026-12-23).

Aanvulling op de les: leg de versie ook vast bij elke tussenstap waarop het besluit steunt, en test het vaststellen na opnieuw openen.

Borging: `besluit-op-verslagversie.test.ts` (use cases), `beschikking.controller.test.ts` (route), `beschikking.integratie.test.ts`
(postgres, ook met twee transacties tegelijk), `BesluitenScherm.test.tsx` (scherm) en twee scenario's in
`aanvragen-en-beschikken.feature`.
