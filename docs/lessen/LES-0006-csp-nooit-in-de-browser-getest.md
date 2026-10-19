# LES-0006: De CSP stond aan, maar niemand had de werkplek eronder in een browser gezien

- Context: werkplek en uitrol (dreigingsmodel M3)
- Categorie: ontbrekende-test
- Herhaling van: nee (verwant aan LES-0003: een groene check bewijst alleen wat hij uitvoert)
- Status: goedgekeurd

## Wat ging er mis

De werkplek in het cluster zette sinds PR #56 een strikte CSP (`default-src 'self'`, M3). In
Chromium blokkeerde die twee dingen op elke pagina:

1. Het `<style>`-element met de CSS van de NL DS-knop (`style-src-elem`). Dezelfde CSS zat ook
   statisch in het CSS-bestand, dus de knop zag er waarschijnlijk goed uit [A]; zonder die
   dubbele import had hij onder de CSP geen stijl gehad.
2. De proef van Zod op `new Function` (`script-src`, eval). Onschuldig, maar wel een schending.

Alle checks waren groen.

## Hoe ontdekt

Bij het opschrijven van de stand van week 4: de PR van #56 noemde "CSP nog niet in een browser
getoetst" als [A]. Een eenmalige proef met Chromium tegen het cluster liet de schendingen in de
console zien.

## Oorzaak

- [F] De CSP stond alleen in nginx (`infra/images/werkplek/default.conf.template`). De
  browsertests en axe draaien in de omgevingstest tegen `vite preview`, zonder die headers; de
  rooktest van `cluster:op` controleert alleen dat de header er is.
- [F] `@nl-design-system-candidate/button-react/css` zet zijn CSS met JavaScript in een
  `<style>`-element (`styleInject` in `dist/css.js`); de gewone export
  (`@nl-design-system-candidate/button-react`) doet dat niet. De werkplek importeerde beide: de
  `/css`-variant en `button-css/button.css`.
- [F] Zod 4 probeert bij het aanmaken van een object-schema of `new Function` mag, tenzij
  `z.config({ jitless: true })` eerder draait (`zod/v4/core/util.js`, `allowsEval`).
- Onderliggende aanname: "de header staat erop, dus M3 is gedekt". Een header is pas een
  maatregel als de applicatie eronder werkt.

## Oplossing

- `Button` uit `@nl-design-system-candidate/button-react` in plaats van de `/css`-variant; de
  stijl komt uit `button-css/button.css` in het CSS-bestand.
- `src/zod-zonder-jit.ts` zet `z.config({ jitless: true })` en laadt als eerste in `main.tsx`.

## Les

Test een securityheader zoals hij uitgerold wordt: draai de browsertests onder dezelfde headers
als productie, en laat elke schending een test laten falen.

## Borging

- Gekozen borging: test. `vite preview` zet de headers uit het nginx-template (één bron,
  `apps/werkplek/vite.config.ts`). De browserdriver legt elke `securitypolicyviolation` op de
  werkplek vast; elk scenario via de browser en de axe-check falen bij een schending. Getest:
  zonder de fix faalden alle scenario's via de browser in de omgevingstest
  (`style-src-elem` en `script-src`); met de fix slagen ze.
- Waar: `apps/werkplek/vite.config.ts`, `tests/drivers/browser/werk-via-de-browser.ts`
  (`nieuweContext`, `cspSchendingen`), `tests/stappen/serenity.ts`,
  `tests/toegankelijkheid/werkplek.ts`.
