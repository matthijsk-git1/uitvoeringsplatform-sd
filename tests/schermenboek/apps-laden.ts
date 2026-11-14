import { existsSync, readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

// Het schermenboek leest dezelfde voorbeelden als de componenttests (`apps/werkplek/src/voorbeelden/`), zonder
// kopie. Die bestanden zijn geschreven voor Vite: imports zonder extensie (of met `.js` in de API) en TypeScript
// die Node niet zelf kan strippen (zoals `constructor(readonly status: number)`). Deze haken laten Node ze toch
// laden, alleen voor de broncode onder `apps/*/src/`: een import zonder extensie of met `.js` wordt het
// `.ts`-bestand ernaast, en de TypeScript wordt omgezet in plaats van alleen gestript. Al het andere (Playwright,
// zod, de bestanden van het schermenboek zelf) laadt Node zoals altijd. Ingebouwd in Node; geen dependency.

const appsMap = new URL('../../apps/', import.meta.url).href;
const isAppbron = (url: string | undefined): url is string =>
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
    if (!isAppbron(url) || !url.endsWith('.ts')) return volgende(url, context);
    const bron = readFileSync(fileURLToPath(url), 'utf8');
    return { format: 'module', source: stripTypeScriptTypes(bron, { mode: 'transform' }), shortCircuit: true };
  },
});
