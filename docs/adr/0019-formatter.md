# ADR-0019: Formatter voor de code: Prettier

- Status: besloten
- Datum: 2026-10-17
- Beslisser: Matthijs (akkoord op optie A met `printWidth` 120, 2026-10-17)

## Context

Het PoC-plan zet "format, lint, typecheck, unittests" vanaf week 1 in de pipeline en noemt
format ook in de Definition of Done. `pnpm controle` heeft lint, typecheck en tests, maar
geen formatcontrole. Alleen `.editorconfig` legt inspringing, regeleinden en witruimte vast,
en niets dwingt dat af. [F]

Waarom het ertoe doet: één persoon reviewt alle code die Claude Code schrijft (ADR-0002). Als
de opmaak varieert, raken de diffs vervuild en kost elke review meer tijd. Een formatter
maakt de opmaak een machinezaak, zodat de review over inhoud gaat. [P]

Randvoorwaarden:
- Geen nieuwe dependency zonder ADR (CLAUDE.md). [F]
- ESLint 10 met `@eslint/js` en `typescript-eslint`, zonder stijlregels (ADR-0010). [F]
- Specificaties en golden cases zijn alleen-lezen voor de agent (CLAUDE.md). Een formatter
  mag die bestanden dus niet herschrijven. [F]
- Supply chain: exacte versies, `minimumReleaseAge` van 1 dag en `trustPolicy`
  (ADR-0009). [F]

Gemeten met Prettier 3.9.10 (`singleQuote`, verder de standaardinstellingen) op de 148
codebestanden (`ts`, `tsx`, `mjs`, `js`, `json`, `yml`, `yaml`, `css`, zonder de lockfile)
op 2026-10-17:
- `printWidth` 100: 96 bestanden wijken af.
- `printWidth` 120: 70 bestanden wijken af. [F]

Die meting telde ook de lockfile en `.claude/` mee. Het formatteercommit zelf, met de
uitsluitingen hieronder, raakte 68 bestanden: 835 regels erbij en 234 eraf. In YAML en JSON
veranderde alleen de opmaak; de inhoud bleef gelijk (geparsed en vergeleken). [F]

## Opties

### Optie A: Prettier, exact gepind
- Voor: de gangbare formatter voor TypeScript, React, JSON, YAML en CSS, met weinig
  instellingen. Er valt daardoor weinig te bespreken. [F]/[A]
- Voor: MIT-licentie, versie 3.9.10 (`latest`, 2026-10-10). Er staat een 4.0 in alpha. [F]
  (npm-register, opgevraagd 2026-10-17)
- Voor: los van ESLint. De linter blijft over fouten gaan en de formatter over opmaak. De
  regels uit ADR-0010 hebben geen stijlregels, dus `eslint-config-prettier` is niet nodig. [A]
- Tegen: een extra tool, met een eigen ignore-bestand en een eenmalig commit dat alleen
  formatteert (70 bestanden). [F]
- Tegen: een update van Prettier kan opmaak verschuiven. Dat ondervangen we met een exacte
  versie zonder `^`, plus Dependabot. [P]

### Optie B: ESLint Stylistic (`@stylistic/eslint-plugin`)
- Voor: geen extra tool; opmaak wordt deel van `pnpm lint`. MIT, versie 5.10.0, met ESLint 10
  als peer. [F] (npm-register, opgevraagd 2026-10-17)
- Tegen: je moet elke regel zelf kiezen en instellen. Dat is precies de discussie die een
  formatter overbodig maakt. Het dekt alleen wat ESLint leest, dus geen YAML of CSS. [A]

### Optie C: Biome als formatter
- Voor: snel, en één binaire tool voor formatteren (en eventueel linten). MIT of Apache 2.0,
  versie 2.5.15. [F] (npm-register, opgevraagd 2026-10-17)
- Tegen: overlapt met ESLint, terwijl ADR-0010 net voor ESLint koos. Een tweede tool met een
  eigen regelset. Het pakket haalt een platformspecifieke binary op. [A]

### Optie D: niet afdwingen
- Voor: geen dependency en geen formatteercommit.
- Tegen: het DoD-punt "format" uit het PoC-plan blijft open. De opmaak blijft afhangen van
  wat de agent toevallig schrijft. [F]/[A]

## Besluit

Optie A. Concreet:
- `prettier` 3.9.10 als exacte devDependency in de root.
- `.prettierrc.json` met `singleQuote: true` en `printWidth: 120`. De rest blijft standaard.
  120 sluit het best aan op de huidige code. [P]
- Prettier formatteert alleen code en configuratie: `ts`, `tsx`, `mjs`, `js`, `json`, `yml`,
  `yaml` en `css`. Markdown niet. Dan blijven de docs, de ADR's en de golden cases zoals
  mensen ze schreven. Gherkin ondersteunt Prettier niet. `.prettierignore` sluit verder de
  lockfile, `dist/` en `coverage/` uit. [P]
- `pnpm format` schrijft, en `pnpm format:controle` controleert. De naam `format` is geen
  pnpm-commando (LES-0001). De controle komt als eerste stap in `scripts/ci/alles.sh`. [P]
- Eén apart commit dat alleen formatteert, waarvan de hash in `.git-blame-ignore-revs` komt.
  Zo blijft `git blame` bruikbaar. [P]

## Gevolgen

- Positief: het DoD-punt "format" is gedekt. Diffs van de agent bevatten geen
  opmaakruis meer, en reviews gaan over inhoud.
- Negatief: één groot formatteercommit (68 bestanden). Openstaande branches krijgen daardoor
  waarschijnlijk merge-conflicten; daarom het commit maken als er geen andere PR's open
  staan. [A]
- Negatief: een extra devDependency om bij te houden.
- Omkeerbaarheid: hoog. Prettier verwijderen kost een regel in `package.json` en een stap in
  `alles.sh`; de geformatteerde code blijft gewoon geldig.

## Aanvulling (2026-11-13): Markdown ook niet bij een losse `prettier --write`

- [F] Markdown viel al buiten de glob van `pnpm format`. Toch draaiden agents en mensen `prettier --write` op
  losse `.md`-bestanden, voor nette tabellen. Prettier lijnt dan alle kolommen van een tabel opnieuw uit. Elke
  PR die één rij van een tabel in het dreigingsmodel wijzigde, raakte zo de hele tabel en botste met elke andere
  PR op dat bestand (#215, #216, #218, #220).
- Besluit (eigenaar, 2026-11-13): `*.md` staat in `.prettierignore`, zodat ook een losse `prettier --write` een
  Markdown-bestand niet meer verandert. De tabellen in `docs/dreigingsmodel/` zijn één keer compact gemaakt:
  geen opvulling met spaties, `| --- |` als scheiding. Een wijziging raakt dan alleen de eigen rij.
- Nieuwe tabellen in Markdown schrijf je compact. Uitlijnen hoeft niet: de tabel wordt toch gerenderd.
