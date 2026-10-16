# Eerste opdracht voor Claude Code (week 1)

Start Claude Code in de root van de repository. Begin in plan mode.

## Stap 1: verkennen en plannen

Plak dit als eerste prompt:

```text
Lees CLAUDE.md, docs/adr/, docs/context/wmo-melding/ en tests/specificaties/.

Doel van week 1: een lege API (NestJS) en een lege werkplek (React met NL Design System)
die bouwen, starten en een health-check geven, plus lint, typecheck en een eerste unittest
die in `pnpm controle` meedraaien.

Maak eerst een plan. Daarin:
- de structuur van apps/api en apps/werkplek, met een domain/-map per module zonder
  framework-imports;
- welke dependencies je wilt toevoegen en waarom (ESLint, Vitest, NestJS, React,
  NL Design System, Kysely of Drizzle);
- een ADR-voorstel voor de keuze Kysely of Drizzle;
- een lintregel die afdwingt dat */domain/ geen framework importeert;
- wat je bewust nog niet doet.

Bouw nog niets. Label onzekerheden met [Q].
```

## Stap 2: bouwen met een goal

Na akkoord op het plan:

```text
/goal `pnpm controle` slaagt; apps/api start en geeft 200 op GET /health;
apps/werkplek bouwt; de lintregel voor */domain/ faalt aantoonbaar op een
bewust fout testbestand dat daarna weer is verwijderd; geen bestanden in
tests/specificaties/ of docs/context/*/golden-cases/ gewijzigd;
of stop na 25 beurten
```

## Stap 3: afronden

- Werk de commando's in CLAUDE.md bij.
- Lesrecord als er onderweg iets misging dat een patroon blootlegt.
- Eén pull request, met in de beschrijving wat bewezen is en wat niet.
