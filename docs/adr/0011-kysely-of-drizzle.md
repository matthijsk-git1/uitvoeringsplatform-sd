# ADR-0011: Getypte SQL: Kysely of Drizzle

- Status: voorgesteld
- Datum: 2026-10-16
- Beslisser: Matthijs

## Context

ADR-0002 kiest Kysely of Drizzle voor getypte SQL, met een eigen ADR in week 1. De keuze
moet passen bij:
- een eigen database per gemeente, met de verbinding per request gekozen op basis van de
  gemeente uit het token (ADR-0003);
- migraties die naar elke gemeentedatabase uitgerold worden (ADR-0003);
- SQL die één persoon goed kan reviewen (ADR-0002);
- alleen geparametriseerde queries, en een append-only audittabel (`.claude/rules/security.md`).

Feiten:
- [F] Kysely: migraties zijn TypeScript-bestanden met `up`- en `down`-functies, met de hand
  geschreven via `db.schema`. Een `Migrator` wordt gebouwd rond één `db`-instantie en draait
  met `migrateToLatest()`. Kysely genereert geen migraties uit een schema. Bron:
  https://kysely.dev/docs/migrations
- [F] Drizzle: `drizzle-kit generate` maakt SQL-migratiebestanden uit het verschil met het
  TypeScript-schema. Toepassen kan met `drizzle-kit migrate` of tijdens runtime met
  `migrate(db)` uit `drizzle-orm/node-postgres/migrator`. Bron:
  https://orm.drizzle.team/docs/migrations
- [F] Beide zijn nog 0.x: kysely 0.29.6, drizzle-orm 0.45.4 (npm-register, 2026-10-16).

## Opties

### Optie A: Kysely
- Voor: een querybuilder die dicht bij SQL ligt en geen eigen schema-DSL heeft [F]; één
  `Migrator` per `db`-instantie past bij één instantie per gemeente [F]; migraties zijn gewone
  code die we in een lus over de gemeenten draaien [A].
- Tegen: migraties schrijven we met de hand [F]; types komen uit handgeschreven interfaces of
  uit een generator zoals `kysely-codegen` (een extra dependency) [A].

### Optie B: Drizzle
- Voor: het schema staat in TypeScript, en migraties worden daaruit gegenereerd [F]; `migrate(db)`
  is ook tijdens runtime aan te roepen, dus ook per gemeente [F].
- Tegen: een eigen schema-DSL, die verder van SQL afstaat [A]; [Q] hoe `drizzle-kit` met N
  databases werkt (staan verbindingsgegevens in `drizzle.config.ts`?) staat niet op de
  migratiepagina en moet nog worden nagezocht.

## Besluit

[P] Kysely. Het ligt dicht bij SQL, zodat de review eenvoudig blijft, en het migratiemodel
(één `Migrator` per database) past direct bij een database per gemeente. Het besluit valt na
review; in week 1 wordt nog niets geïnstalleerd.

## Gevolgen

- Positief: SQL blijft zichtbaar en controleerbaar; migratie per gemeente is gewone code.
- Negatief: migraties en types zijn handwerk, of vragen `kysely-codegen` (met eigen afweging).
- [Q] Hoe borgen we dat een query nooit een verbinding van een andere gemeente krijgt? Dat is
  een ontwerp voor de databaseadapter, los van deze keuze.
- Omkeerbaarheid: hoog zolang er weinig queries zijn; laag zodra veel modules erop bouwen.
