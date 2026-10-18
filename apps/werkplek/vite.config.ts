import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// De securityheaders van nginx (dreigingsmodel M3), één bron: het template van het werkplek-image.
// vite preview zet ze ook, zodat de browsertests en axe onder dezelfde CSP draaien als het
// cluster (LES-0006). De devserver niet: die zet zelf inline scripts voor hot reload.
const securityheaders = Object.fromEntries(
  [
    ...readFileSync(new URL('../../infra/images/werkplek/default.conf.template', import.meta.url), 'utf8').matchAll(
      /^\s*add_header\s+(\S+)\s+"([^"]*)"\s+always;/gm,
    ),
  ].map(([, naam, waarde]) => [naam, waarde]),
);
if (!securityheaders['Content-Security-Policy']) throw new Error('Geen CSP in het nginx-template van de werkplek');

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
  },
});
