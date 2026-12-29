import { expect, it } from 'vitest';
import { GEEN_ZAAK } from '../../../archief/adapters/database/bewaring-opslag.js';
import { IN_DE_LIJST, NIET_IN_DE_LIJST } from './raadplegingen-opslag.js';

// R-072: een objecttype dat hier ontbreekt, valt stil uit "Wie zag mijn gegevens", terwijl de inwoner recht heeft op elke raadpleging
// (B-019). De test op de audit in `archief/bewaring.integratie.test.ts` eist dat elk objecttype in GEEN_ZAAK staat; deze dat Inkomen elk
// daarvan toont, of zegt waarom niet.
it('elk objecttype van Inkomen staat in de lijst van de inwoner, of er staat bij waarom niet', () => {
  const vanInkomen = GEEN_ZAAK.filter((o) => o.startsWith('inkomen'));
  expect([...IN_DE_LIJST, ...Object.keys(NIET_IN_DE_LIJST)].sort()).toEqual([...vanInkomen].sort());
});
