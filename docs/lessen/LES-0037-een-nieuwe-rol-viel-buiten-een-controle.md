# LES-0037: Een nieuwe databaserol viel buiten de controle van het herstel

- Context: database, herstel uit een back-up (`apps/api/src/database/back-up-sql.ts`)
- Categorie: tenantgrens
- Herhaling van: nee
- Status: voorstel

## Wat ging er mis

Het herstel weigert een back-up met een grant aan een rol van een andere gemeente. Het kende daarvan alleen `app_` en `kennisgever_`. Van de vijf rollen die er
daarna bij kwamen, zag het een grant aan een andere gemeente niet. Er is geen back-up van een andere gemeente teruggezet: een echte back-up noemt altijd ook `app_`, en de
controle op de audit staat er nog achter.

## Hoe ontdekt

Door de drift-check, eerst bij `teambeheer_` (#416, 2026-12-09) en opnieuw toen er zeven rollen waren (#653, 2026-12-29). Geen test zag het.

## Oorzaak

De controle had een eigen lijst van rollen, uitgeschreven in een reguliere expressie. ADR-0050 maakte later één lijst voor alle rollen, met een test die de kopieën gelijk
houdt, maar deze plek stond niet bij die kopieën. Een rol die ontbreekt, geeft hier geen fout: de controle laat dan juist meer door.

## Oplossing

De controle leest de rollen uit `DATABASEROLLEN`, dezelfde lijst als `infra/compose/init/rollen-per-gemeente.txt`.

## Les

Een controle met een eigen lijst van wat ze moet weigeren, wordt ongemerkt zwakker als er iets bij komt. Laat haar de gedeelde lijst lezen.

## Borging

- Gekozen borging: test. Ze loopt over dezelfde lijst, dus een nieuwe rol doet vanzelf mee.
- Waar: `apps/api/src/database/back-up-sql.test.ts` ("kent de rol ..."), en `apps/api/src/gemeente/databaserollen.test.ts` voor de lijst zelf.
