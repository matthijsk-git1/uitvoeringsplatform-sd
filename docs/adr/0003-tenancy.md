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

Aanvulling (2026-12-25, AUD-009; akkoord van Matthijs op 2026-12-24): een logregel is JSON, en een verzoek is te volgen van het foutscherm tot de database.

- [F] Tot nu toe was een regel tekst (`vlietdorp: ...`), zonder tijd en niveau, en zonder iets dat de regels van één verzoek verbindt. Van een onverwachte fout stond alleen de soort in de log, dus niet waar in de code het misging. Gaf de API geen antwoord, dan logde niemand iets.
- **Vorm.** Elke regel van de API, de BFF, de kennisgever en de ketenverzender is één JSON-object: `tijd`, `niveau` (`info`, `waarschuwing` of `fout`), `gemeente` en `tekst`, en als ze er zijn `soort` (naam en code van de fout), `verzoek` en `plek`. Wat hierboven staat over de gemeente en over `-` geldt onverkort. Ook de regels van NestJS zelf hebben nu deze vorm (`nest-log.ts`), met `-` als gemeente.
- **Verzoeknummer.** De BFF maakt bij elk verzoek een willekeurig nummer van twaalf tekens in groepen van vier, zoals `7K2M-Q9XD-4TWH`: zonder letters die op een cijfer lijken, en nooit negen cijfers op een rij, zodat het geen BSN kan zijn. Het zegt niets over de gebruiker of de zaak. De BFF stuurt het naar de API in de kop `X-Verzoeknummer` en geeft het in dezelfde kop aan de browser. Een nummer dat de browser stuurt, telt niet. De API neemt het nummer van de BFF over als de vorm klopt, en maakt anders een eigen nummer. Het nummer staat in de log en niet in de audittrail.
- **De plek.** Bij een fout staan hoogstens vijf plekken in de code (`bestand:regel`), nooit de melding. De melding gaat eerst uit de stack, en daarna telt alleen wat precies de vorm van een plek heeft. Is de melding er niet uit te halen, dan staat er geen plek.
- **De BFF** logt nu ook dat de API geen antwoord gaf (502) of niet op tijd (504), met de gemeente uit de sessie en alleen de methode. Het pad staat er niet bij, want daar staat een zaaknummer in.
- **Op het scherm.** De werkplek toont het nummer boven het scherm bij een 500, 502 of 504, met de vraag het door te geven als het steeds misgaat. Bij 503 (even bezet) niet. In het portaal staat het nummer nog niet: een tekst voor inwoners vraagt een eigen akkoord. [Q]
- **Commando's** die iemand met de hand draait (`migreer`, het herstel en `vernietig`) blijven gewone tekst schrijven: een mens leest de uitkomst, en de scripts in `scripts/cluster/` ook.
- [Q] Wacht op de hosting: waar de log naartoe gaat, hoelang die blijft, en wie een alarm krijgt.
- Getest in `log.test.ts`, `plek.test.ts`, `verzoeknummer.test.ts`, `nest-log.test.ts` en `onverwachte-fout.filter.test.ts` van de API, in `log.test.ts` (ook dat de kopieën gelijk zijn), `onverwachte-fout.filter.test.ts` en `api-proxy.controller.test.ts` van de BFF, en in `App.test.tsx` van de werkplek.

Aanvulling (2026-12-30, #478 punt 1): wie in `apps/api/src` nog naar console schrijft. De zin van 2026-12-04 noemt alleen `log.ts` en de stopregel van de kennisgever; dat klopt niet meer.

- [F] De stopregels van de kennisgever, de ketenverzender en het betaalproces gaan nu via `log.ts`.
- [F] Buiten `log.ts` schrijven alleen de drie exec-probes naar console: `kennisgever/probe.ts`, `ketenverzender/probe.ts` en `betaler/probe.ts`, elk twee regels met een `eslint-disable` en een reden.
- [P] Die regels horen niet bij de log. Ze beginnen met `probe:`, zijn een vaste tekst zonder gegevens, en Kubernetes toont ze bij de gebeurtenis van de pod. Ze hebben daarom geen gemeente en geen `-`.

## Gevolgen

- Positief: harde scheiding, export en herstel per gemeente, sleutel per gemeente mogelijk.
- Negatief: meer databases en migraties per tenant uitrollen; beheerlast bij veel gemeenten. [Q] benchmark bij 10, 50, 100 en 300 tenants.
- Omkeerbaarheid: laag zodra er productiedata is; nu nog hoog.
