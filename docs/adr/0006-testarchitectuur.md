# ADR-0006: Testarchitectuur: drie lagen en screenplay

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs

## Context

Acceptatietests die knoppen en velden noemen breken bij elke UI-wijziging en laten bedrijfslogica ongemerkt in de frontend sluipen. Bron: Farley en Humble, Continuous Delivery; Kerkvliet, Why Your DSL Needs Two Drivers (2026). [F]

## Besluit

Drie lagen: specificaties in domeintaal (tests/specificaties/), een DSL volgens het screenplay pattern (tests/dsl/) en protocol drivers (tests/drivers/). Geselecteerde kernhandelingen moeten via een browser- en een API-driver werken; dat is een architectuurtest, geen verplichting voor elk scenario. Per niveau een eigen doel: domein- en unittests voor regels en invarianten, API-acceptatietests voor use cases, autorisatie en audit, browser-golden-paths voor gebruikersinteractie, contracttests voor ketenberichten, en securitytests voor tenantgrenzen. Specificaties en golden cases zijn alleen-lezen voor de agent.

## Gevolgen

- Positief: tests overleven UI-wijzigingen; frontendlogica wordt zichtbaar; de agent kan de lat niet verlagen.
- Negatief: meer opzetwerk aan het begin.
- Omkeerbaarheid: hoog.
