// De ingang van het schermenboek (`pnpm schermenboek`), in gewoon JavaScript: elke Node voert dit uit, ook een
// die zelf geen TypeScript kan laden. Eerst de versie, dan de haken, dan `./schermenboek.ts`.
//
// De haken laden alle TypeScript van het schermenboek zelf. Node 22.18 en nieuwer stript de typen ook zelf, maar
// 22.15 tot en met 22.17 alleen met een vlag; zo werkt het vanaf 22.15 zonder vlag. Daarnaast leest het
// schermenboek dezelfde voorbeelden als de componenttests (`apps/werkplek/src/voorbeelden/`), zonder kopie. Die
// zijn geschreven voor Vite: imports zonder extensie (of met `.js` in de API) en TypeScript die niet alleen te
// strippen is (zoals `constructor(readonly status: number)`). Voor de broncode onder `apps/*/src/` wordt een import
// zonder extensie of met `.js` het `.ts`-bestand ernaast, en wordt de TypeScript omgezet in plaats van gestript.
// Al het andere (Playwright, zod) laadt Node zoals altijd. Ingebouwd in Node; geen dependency.

import { existsSync, readFileSync } from 'node:fs';
import nodeModule from 'node:module';
import { fileURLToPath } from 'node:url';

// `registerHooks` bestaat sinds Node 22.15, `stripTypeScriptTypes` sinds 22.13. Via de standaardexport, zodat een
// oudere Node deze melding geeft in plaats van een fout bij het linken van een benoemde import.
const { registerHooks, stripTypeScriptTypes } = nodeModule;
if (typeof registerHooks !== 'function' || typeof stripTypeScriptTypes !== 'function') {
  console.error(
    'FOUT: het schermenboek vraagt Node 22.15 of nieuwer (module.registerHooks en module.stripTypeScriptTypes); ' +
      `dit is Node ${process.versions.node}.`,
  );
  process.exit(1);
}

const appsMap = new URL('../../apps/', import.meta.url).href;
const schermenboekMap = new URL('./', import.meta.url).href;
const isAppbron = (url) =>
  url !== undefined && url.startsWith(appsMap) && /^[^/]+\/src\//.test(url.slice(appsMap.length));

registerHooks({
  resolve(specifier, context, volgende) {
    if (isAppbron(context.parentURL) && /^\.\.?\//.test(specifier)) {
      const zonderJs = specifier.replace(/\.js$/, '');
      if (!/\.[a-z]+$/.test(zonderJs)) {
        const ts = new URL(`${zonderJs}.ts`, context.parentURL);
        if (existsSync(fileURLToPath(ts))) return volgende(ts.href, context);
      }
    }
    return volgende(specifier, context);
  },
  load(url, context, volgende) {
    if (!url.endsWith('.ts')) return volgende(url, context);
    const mode = isAppbron(url) ? 'transform' : url.startsWith(schermenboekMap) ? 'strip' : undefined;
    if (mode === undefined) return volgende(url, context);
    const bron = readFileSync(fileURLToPath(url), 'utf8');
    return { format: 'module', source: stripTypeScriptTypes(bron, { mode }), shortCircuit: true };
  },
});

await import('./schermenboek.ts');
