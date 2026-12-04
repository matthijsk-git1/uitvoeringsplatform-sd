# ADR-0003: Tenancy: database per gemeente, als hypothese

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs

## Context

Gegevens van gemeenten mogen nooit door elkaar lopen. Opties: gedeeld schema met tenant-id per rij, database per gemeente, of eigen omgeving per gemeente. Een database per gemeente is alleen een scheiding als ook de identiteit, verbinding, logging, zoekindex en back-ups per gemeente gescheiden zijn. [P]

## Besluit

Elke gemeente een eigen PostgreSQL-database met een eigen databaserol die alleen bij die database kan. De backend kiest per request de verbinding op basis van de gemeente uit het token. Er is geen code-pad naar de database van een andere gemeente. Gedeelde voorzieningen (logs, later zoekindex en opslag) dragen de gemeente als verplicht kenmerk.

Aanvulling (2026-11-12, ADR-0031, #164): een proces zonder request, zoals de kennisgever, heeft geen token. Het neemt de gemeenten uit de configuratie (`GEMEENTEN`) en draait per gemeente een eigen ronde, met de eigen rol van die gemeente (`kennisgever_<naam>`, ADR-0012) via `GemeenteDatabases.voor(gemeente)`. Ook dan is er geen code-pad naar de database van een andere gemeente. [F]

Aanvulling (2026-11-12, #99 punt 1): de log van de API, de kennisgever en de migratie draagt de gemeente nu als verplicht kenmerk. Alles gaat via `apps/api/src/log/log.ts`: elke regel begint met de gemeente (`vlietdorp: ...`), en het type laat alleen een `GemeenteId` of `-` toe. `-` staat voor een regel die niet bij één gemeente hoort, zoals het opstarten van de kennisgever of een verzoek zonder geldig token; een gemeentenaam begint altijd met een letter. Van een fout komen alleen de naam en de code in de regel, nooit de melding. Een exceptionfilter (`apps/api/src/log/onverwachte-fout.filter.ts`) logt elke fout die geen HttpException is, met de gemeente uit het token, de route als patroon en de naam en code van de fout; het antwoord aan de client blijft hetzelfde. De tests: `log.test.ts` (ook een typetest met `@ts-expect-error`), `onverwachte-fout.filter.test.ts` (elk antwoord gelijk aan dat van een app zonder het filter, één regel bij een onverwachte fout, geen bij een bekende HTTP-fout), `verdelen-na-ontvangst.test.ts` en de test van `maakPool`. [F] De BFF logt nog geen verzoeken; wat die moet loggen, is de open vraag van dreigingsmodel I7. [Q] (Sinds 2026-12-04 heeft de BFF wel hetzelfde foutfilter, met de gemeente uit de sessie; ADR-0018, aanvulling 2026-12-04.) De eigen regels van NestJS bij het opstarten (modules, routes) hebben nog geen gemeente; ze bevatten geen gegevens uit een verzoek. [A]

Aanvulling (2026-12-04, #196 punt 2; akkoord van Matthijs op 2026-12-04): migratie 0018 logde nog met `console.log`, met de databasenaam in plaats van de gemeente, en de foutmelding met de interne ID's die ADR-0029 (aanvulling 2026-11-12) belooft, kwam nooit bij de beheerder: `migreer-cli` logt van een fout alleen naam en code. [F] Besluit: 0018 wordt aangepast, maar alleen de log en de soort van de fout. Wat `up` en `down` met het schema doen, blijft gelijk. Een uitgevoerde migratie draait niet opnieuw, want Kysely onthoudt alleen de naam; een herstel uit een back-up van vóór 0018 en een nieuwe gemeente draaien hem wel. [F] Wat er nu is: `gemeenteVanDatabase` in `log.ts` leidt voor de log de gemeente af uit `current_database()` (`gemeente_<naam>`, anders `-`); een migratie krijgt van Kysely geen gemeente. Een migratie die bewust weigert, gooit `MigratieGeweigerd` (`database/migratie-geweigerd.ts`), met alleen interne ID's in de tekst. `migreer-cli` en `herstel-cli` tonen die tekst, van elke andere fout nog steeds alleen naam en code. [F] Een lintregel `no-console` in `apps/api/src` borgt "alles via `log.ts`": alleen `log.ts` zelf en de stopregel van de kennisgever schrijven naar console, elk met een `eslint-disable` en een reden; tests mogen console bespioneren (gevallen in `scripts/ci/test-lintregel.mjs`). Getest in `log.test.ts`, `migratie-geweigerd.test.ts` en `migratie-0018.integratie.test.ts`. [F]

## Gevolgen

- Positief: harde scheiding, export en herstel per gemeente, sleutel per gemeente mogelijk.
- Negatief: meer databases en migraties per tenant uitrollen; beheerlast bij veel gemeenten. [Q] benchmark bij 10, 50, 100 en 300 tenants.
- Omkeerbaarheid: laag zodra er productiedata is; nu nog hoog.
