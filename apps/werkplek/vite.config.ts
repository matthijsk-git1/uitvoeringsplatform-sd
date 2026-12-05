import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { TIJD_PER_TEST_MS } from './src/test/tijden';

// De securityheaders van nginx (dreigingsmodel M3), één bron: het template van het werkplek-image.
// vite preview zet ze ook, zodat de browsertests en axe onder dezelfde CSP draaien als het
// cluster (LES-0006). De devserver niet: die zet zelf inline scripts voor hot reload.
const template = readFileSync(new URL('../../infra/images/werkplek/default.conf.template', import.meta.url), 'utf8');
const securityheaders = Object.fromEntries(
  [...template.matchAll(/^\s*add_header\s+(\S+)\s+"([^"]*)"\s+always;/gm)].map(([, naam, waarde]) => [naam, waarde]),
);
if (!securityheaders['Content-Security-Policy']) throw new Error('Geen CSP in het nginx-template van de werkplek');
// Cache-Control op de schermen: geen pagina in de back/forward-cache (VS8). nginx kiest de waarde per pad
// ($cachebeleid); vite preview zet de standaardwaarde op alles, ook op de assets. Dat scheelt alleen snelheid.
const cachebeleid = /^map \$uri \$cachebeleid \{[^}]*^\s*default "([^"]+)";/m.exec(template)?.[1];
if (!cachebeleid) throw new Error('Geen Cache-Control voor de schermen in het nginx-template van de werkplek');
securityheaders['Cache-Control'] = cachebeleid;

// Eén origin (ADR-0018): de devserver zet /auth en /api door naar de BFF. localhost:5173 is
// ook de redirect-URI van de client werkplek in Keycloak.
const bff = `http://127.0.0.1:${process.env['BFF_PORT'] ?? '3001'}`;
const server = { host: 'localhost', port: 5173, strictPort: true, proxy: { '/auth': bff, '/api': bff } };

export default defineConfig({
  plugins: [react()],
  server,
  // vite preview serveert de gebouwde werkplek op dezelfde manier (omgevingstest, browserdriver).
  preview: { ...server, headers: securityheaders },
  test: {
    environment: 'jsdom',
    // De NL DS-componenten importeren hun eigen CSS; Vite moet die verwerken, niet Node.
    server: { deps: { inline: [/@nl-design-system-candidate\//] } },
    // De wachttijd van `findBy*` en `waitFor` in elk testbestand, onder de tijd per test (LES-0018).
    setupFiles: ['./src/test/wachttijd.ts'],
    testTimeout: TIJD_PER_TEST_MS,
  },
});
