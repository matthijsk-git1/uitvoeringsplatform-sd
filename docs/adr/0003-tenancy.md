# ADR-0003: Tenancy: database per gemeente, als hypothese

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs

## Context

Gegevens van gemeenten mogen nooit door elkaar lopen. Opties: gedeeld schema met tenant-id per rij, database per gemeente, of eigen omgeving per gemeente. Een database per gemeente is alleen een scheiding als ook de identiteit, verbinding, logging, zoekindex en back-ups per gemeente gescheiden zijn. [P]

## Besluit

Elke gemeente een eigen PostgreSQL-database met een eigen databaserol die alleen bij die database kan. De backend kiest per request de verbinding op basis van de gemeente uit het token. Er is geen code-pad naar de database van een andere gemeente. Gedeelde voorzieningen (logs, later zoekindex en opslag) dragen de gemeente als verplicht kenmerk.

Aanvulling (2026-11-12, ADR-0031, #164): een proces zonder request, zoals de kennisgever, heeft geen token. Het neemt de gemeenten uit de configuratie (`GEMEENTEN`) en draait per gemeente een eigen ronde, met de eigen rol van die gemeente (`kennisgever_<naam>`, ADR-0012) via `GemeenteDatabases.voor(gemeente)`. Ook dan is er geen code-pad naar de database van een andere gemeente. [F]

## Gevolgen

- Positief: harde scheiding, export en herstel per gemeente, sleutel per gemeente mogelijk.
- Negatief: meer databases en migraties per tenant uitrollen; beheerlast bij veel gemeenten. [Q] benchmark bij 10, 50, 100 en 300 tenants.
- Omkeerbaarheid: laag zodra er productiedata is; nu nog hoog.
