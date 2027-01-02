import { expect, it } from 'vitest';
import { GEEN_ZAAK } from '../../../archief/adapters/database/bewaring-opslag.js';
import { OBJECTTYPES_VAN_HET_DOSSIER } from './jeugddossier-opslag.js';
import { IN_DE_LIJST, NIET_IN_DE_LIJST } from './raadplegingen-opslag.js';

// R-024 van wmo-melding: een objecttype dat hier ontbreekt, valt stil uit "Wie zag mijn gegevens", terwijl de ouder die namens het kind handelt recht
// heeft op elke raadpleging (B-019). De test op de audit in `archief/bewaring.integratie.test.ts` eist dat elk objecttype in GEEN_ZAAK staat;
// deze dat Jeugd elk daarvan toont, of zegt waarom niet.
it('elk objecttype van Jeugd staat in de lijst van de ouder, of er staat bij waarom niet', () => {
  const vanJeugd = GEEN_ZAAK.filter((o) => o.startsWith('jeugd'));
  expect([...IN_DE_LIJST, ...Object.keys(NIET_IN_DE_LIJST)].sort()).toEqual([...vanJeugd].sort());
});

it('wat bij het dossier van een aanvraag van een ouder hoort, staat in de lijst', () => {
  const vanEenOuder = OBJECTTYPES_VAN_HET_DOSSIER.filter((o) => o !== 'jeugdontvangenbericht');
  expect([...IN_DE_LIJST].sort()).toEqual([...vanEenOuder].sort());
});
