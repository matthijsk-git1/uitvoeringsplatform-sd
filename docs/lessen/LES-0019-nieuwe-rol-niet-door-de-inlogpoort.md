# LES-0019: Een nieuwe rol kwam niet door de inlogpoort van de BFF

- Context: beheer (R-023, ADR-0035), werkplek en BFF
- Categorie: ontbrekende-test
- Herhaling van: nee
- Status: goedgekeurd (Matthijs, 2026-12-07)

## Wat ging er mis

De beheerder (`bram`, rol `beheerder`) kon niet inloggen in de werkplek. De BFF vraagt na het inloggen `GET /ik` om de
rol te toetsen (ADR-0026) en weigert bij een 403; `GET /ik` liet alleen `consulent`, `teamleider` en `inwoner` toe.
De beheerroutes zelf werkten.

## Hoe ontdekt

De axe-run van de werkplek in `pnpm controle:omgeving` (echte Keycloak, BFF en API): het inloggen als Bram wachtte
vergeefs op de knop Uitloggen. Stap 4 en 5 van het plan hadden unit-, controller- en integratietests van de
beheerroutes met een token dat de API zelf maakt of uit de testclient haalt, en componenttests met een nagebootste BFF;
geen daarvan gaat door de inlog van de BFF.

## Oorzaak

Wie mag inloggen, staat op een tweede plek dan de routes: de `@Rollen` van `GET /ik`. Bij een nieuwe rol is alleen
de plek van de nieuwe routes bijgewerkt. Een test die alleen de nieuwe routes raakt, ziet de poort ervoor niet.

## Oplossing

`GET /ik` laat ook `beheerder` toe (PR #403, stap 5 van `plan-beheer-teams-en-medewerkers.md`).

## Les

Krijgt een testgebruiker een nieuwe rol, toets dan dat die rol door het inloggen komt, niet alleen dat de routes van
de rol werken.

## Borging

- Gekozen borging: test. Elke realmrol die een testgebruiker in de realm-exports heeft, krijgt 200 op `GET /ik`; zonder
  de fix faalt hij voor `beheerder`. De axe-run en de specificaties via de browser loggen ook echt in.
- Waar: `apps/api/src/authenticatie/guards.test.ts` (`elke rol van een testgebruiker in de realms op GET /ik`)
