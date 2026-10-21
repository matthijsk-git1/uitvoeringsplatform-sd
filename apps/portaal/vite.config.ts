import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Dezelfde securityheaders als de werkplek (dreigingsmodel M3), uit het nginx-template van het
// werkplek-image: een eigen image voor het portaal volgt met de uitrol in het cluster (ADR-0026).
// vite preview zet ze, zodat axe onder dezelfde CSP draait (LES-0006); de devserver niet.
const securityheaders = Object.fromEntries(
  [
    ...readFileSync(new URL('../../infra/images/werkplek/default.conf.template', import.meta.url), 'utf8').matchAll(
      /^\s*add_header\s+(\S+)\s+"([^"]*)"\s+always;/gm,
    ),
  ].map(([, naam, waarde]) => [naam, waarde]),
);
if (!securityheaders['Content-Security-Policy']) throw new Error('Geen CSP in het nginx-template van de werkplek');

// Eén origin (ADR-0018): /auth en /api naar de BFF van het portaal (BFF_APP=portaal). localhost:5174
// is de redirect-URI van de client portaal in Keycloak.
const bff = `http://127.0.0.1:${process.env['BFF_PORT'] ?? '3002'}`;
const server = { host: 'localhost', port: 5174, strictPort: true, proxy: { '/auth': bff, '/api': bff } };

export default defineConfig({
  plugins: [react()],
  server,
  preview: { ...server, headers: securityheaders },
  test: {
    environment: 'jsdom',
    // De NL DS-componenten importeren hun eigen CSS; Vite moet die verwerken, niet Node.
    server: { deps: { inline: [/@nl-design-system-candidate\//] } },
  },
});
