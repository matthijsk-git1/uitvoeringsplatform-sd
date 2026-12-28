# LES-0022 · De versie dekte niet alles wat op het scherm stond

- Context: API en werkplek, besluit van Jeugd vaststellen (R-043)
- Categorie: ontbrekende-test
- Herhaling van: nee; kwam zelf twee keer terug bij de Wmo (2026-12-23 en 2026-12-28, onderaan)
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

## Herhaling, 2026-12-28: de aanbieder en het product (Wmo)

Wijzigde de gemeente de aanbieder van een voorziening nadat een besluit was goedgekeurd, dan slaagde het vaststellen en ging de toewijzing naar de nieuwe
aanbieder. Niemand kreeg daar iets van te zien. Gevonden bij het uitwerken van de schermen waarmee de gemeente haar aanbod zelf beheert, en nagespeeld met een
integratietest.

Bij AUD-016 is wel vastgelegd met welke toets en ondertekening was aangeboden, omdat die in de beschikking staan of haar route bepalen. De aanbieder staat bij
de Wmo niet in de beschikking, en stond dus op geen scherm. Daardoor viel hij buiten die lijst, terwijl het besluit er wel naartoe leidt.

Aanvulling op de les: kijk niet alleen naar wat er in het besluit staat, maar ook naar wat het systeem er daarna mee doet. Alles wat het pas bij het gevolg
opzoekt en wat de gemeente kan wijzigen, hoort op het scherm vóór het besluit en in de aanbieding.

Borging: GC-260 en GC-261 (`besluit-op-verslagversie.test.ts`), GC-262 (`besluitroute.test.ts` van Jeugd), `beschikking.integratie.test.ts` (postgres),
`BesluitenScherm.test.tsx` (scherm) en een scenario in `aanvragen-en-beschikken.feature`.
