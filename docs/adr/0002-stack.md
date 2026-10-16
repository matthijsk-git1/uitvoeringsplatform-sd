# ADR-0002: Stack voor de PoC: TypeScript met NestJS

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs

## Context

De kwaliteitsgrens van de PoC is de review door één persoon. Claude Code schrijft alle gangbare stacks goed; het reviewen niet. Centric kan later een andere stack willen. [F] Opties waren TypeScript van voor tot achter, Kotlin of Java met Spring Boot, of .NET.

## Besluit

TypeScript van voor tot achter. Node.js LTS, pnpm-monorepo, NestJS voor de backend (modules en dependency injection passen bij een modulaire monoliet), Kysely of Drizzle voor getypte SQL (keuze in week 1, met eigen ADR), Zod op elke grens, React met NL Design System, Vitest, Playwright en Serenity/JS. TypeScript in strict mode.

Afspraak: één NestJS-module per bounded context, met een domain/-map zonder NestJS-imports. Decorators, controllers en providers alleen in de adapterlaag.

## Gevolgen

- Positief: één taal om te reviewen; gedeelde types tussen API, werkplek en tests.
- Negatief: minder gangbaar voor grote transactionele overheidssystemen dan Java of .NET. [A]
- Omkeerbaarheid: middel. De domeinlaag is framework-vrij en dus overdraagbaar; de adapters niet.
