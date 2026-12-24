import { readFileSync } from 'node:fs';

// Het overzicht van de bouwstenen, alleen voor het schermenboek (`tests/schermenboek/bouwstenen/`). Geen eigen vite:
// het schermenboek start de vite van de werkplek met dit bestand, en dat bestand importeert daarom niets uit vite.
// De JSX zet vite zelf om (de tsconfig zegt `react-jsx`). vite preview zet dezelfde securityheaders als nginx voor
// werkplek en portaal (dreigingsmodel M3), zodat een bouwsteen die de CSP schendt, in het schermenboek faalt (LES-0006).
const template = readFileSync(new URL('../../../infra/images/werkplek/default.conf.template', import.meta.url), 'utf8');
const headers = Object.fromEntries(
  [...template.matchAll(/^\s*add_header\s+(\S+)\s+"([^"]*)"\s+always;/gm)].map(([, naam, waarde]) => [naam, waarde]),
);
if (!headers['Content-Security-Policy']) throw new Error('Geen CSP in het nginx-template van de werkplek');

export default {
  root: new URL('.', import.meta.url).pathname,
  build: { outDir: 'dist', emptyOutDir: true },
  preview: { headers },
};
