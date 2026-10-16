# ADR-0010: Lint- en build-tooling: ESLint, TypeScript 6.0 en Vite

- Status: besloten
- Datum: 2026-10-16
- Beslisser: Matthijs

## Context

Week 1 levert een lege API en werkplek met lint, typecheck en tests in `pnpm controle`.
ADR-0002 noemt TypeScript, NestJS, React, Vitest en NL Design System, maar geen linter, geen
build-tool voor de werkplek en geen TypeScript-versie. ADR-0001 vraagt een lintregel die de
domeinlaag vrijhoudt van frameworks. Volgens CLAUDE.md komt er geen nieuwe dependency zonder
ADR.

- [F] `typescript-eslint` 8.71.2 heeft als peer `typescript >=4.8.4 <6.1.0`. TypeScript 7.0.2
  (de native compiler, sinds 2026-07-08 de npm-tag `latest`) wordt niet ondersteund. De laatste
  6.0.x is 6.0.3. Bron: npm-register, opgevraagd op 2026-10-16.
- [F] Nieuwe NestJS 12-projecten krijgen standaard oxlint in plaats van ESLint. Bron:
  releasenotes NestJS v12.0.0, https://github.com/nestjs/nest/releases/tag/v12.0.0
- [F] `@vitejs/plugin-react` 6.1.2 vereist Vite 8; Vitest 5.0.5 ondersteunt Vite 6 tot en met 8.

## Opties

### Optie A: ESLint 10 met typescript-eslint, TypeScript 6.0
- Voor: volwassen en gangbaar; `no-restricted-imports` en `no-restricted-syntax` dekken de
  domeinregel zonder extra plugin [F]; de ESLint-API (`lintText`) laat de regel permanent
  testen zonder bestanden te schrijven [F].
- Tegen: TypeScript blijft op 6.0.x tot typescript-eslint 7 ondersteunt [F]; we lopen dus
  achter op `latest`.

### Optie B: oxlint, TypeScript 7
- Voor: standaard in NestJS 12 [F]; snel; TypeScript 7 mogelijk.
- Tegen: [Q] of oxlint `no-restricted-imports` met patronen en de syntaxregel voor de klok net
  zo ondersteunt is nog niet nagegaan; een minder bekende regelset [A].

## Besluit

Optie A. Concreet:
- TypeScript 6.0.3, ESLint 10 met `@eslint/js` en `typescript-eslint` (zonder type-informatie;
  de typecheck doet `tsc`), en `globals`.
- Vite 8 met `@vitejs/plugin-react` voor de werkplek.
- Rendertests in Vitest met `jsdom` en `@testing-library/react`.
- Geen `@nestjs/cli`: de API bouwt met `tsc` en start met `node dist/main.js`.
- Eén `eslint.config.js` in de root. Voor `apps/*/src/**/domain/**` en
  `packages/*/src/**/domain/**` zijn alleen relatieve imports binnen `domain/` toegestaan, en
  geen `Date.now()` of `new Date()` zonder argument. Uitzonderingen alleen via een ADR.
- `GET /health` is publiek: geen token, geen gemeente, geen persoonsgegevens. Dat is een
  bewuste uitzondering op `.claude/rules/security.md`. Als de authenticatie komt, wordt de
  guard globaal en krijgt alleen `/health` een expliciete markering.

## Gevolgen

- Positief: de domeinregel wordt automatisch bewaakt en in `pnpm controle` permanent bewezen
  (`scripts/ci/test-lintregel.mjs`).
- Negatief: TypeScript 7 en zijn snelheidswinst wachten op typescript-eslint.
- Negatief: Vitest gebruikt esbuild, dat `emitDecoratorMetadata` niet ondersteunt [A]. Voor
  NestJS-injectie op type is later waarschijnlijk een swc-plugin nodig, met een eigen ADR [Q].
- [Q] Wanneer ondersteunt typescript-eslint TypeScript 7? Daarna heroverwegen. Tot dan
  negeert Dependabot `typescript` vanaf 6.1.0 (`.github/dependabot.yml`).
- Omkeerbaarheid: hoog. Linter en build-tool zijn te vervangen zonder applicatiecode te raken.
