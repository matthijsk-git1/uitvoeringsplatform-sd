import { expect, it } from 'vitest';
import { IN_DE_LIJST, NIET_IN_DE_LIJST } from '../../../wmo-melding/adapters/database/raadplegingen-opslag.js';
import { GEEN_ZAAK, OBJECTTYPES_VAN_DE_ZAAK } from './bewaring-opslag.js';

// R-024: een objecttype dat hier ontbreekt, valt stil uit "Wie zag mijn gegevens", terwijl de inwoner recht heeft op elke raadpleging (B-019). De test op de
// audit in `archief/bewaring.integratie.test.ts` eist dat elk objecttype in één van de twee lijsten van de bewaring staat; deze dat de Wmo elk daarvan toont, of
// zegt waarom niet. Jeugd en Inkomen lezen hun eigen regels, elk met zo'n test. Hij staat hier omdat de Wmo archief niet kent (`grenzen.test.ts`).
// Dat de query elk type ook echt vindt, toetst `wmo-melding/raadplegingen-per-objecttype.integratie.test.ts`.
it('elk objecttype buiten Jeugd en Inkomen staat in de lijst van de inwoner, of er staat bij waarom niet', () => {
  const vanDeWmo = [...OBJECTTYPES_VAN_DE_ZAAK, ...GEEN_ZAAK].filter((o) => !/^(jeugd|inkomen)/.test(o));
  expect([...IN_DE_LIJST, ...Object.keys(NIET_IN_DE_LIJST)].sort()).toEqual([...vanDeWmo].sort());
});

it('wat bij een zaak hoort, staat in de lijst', () => {
  expect(IN_DE_LIJST).toEqual(expect.arrayContaining([...OBJECTTYPES_VAN_DE_ZAAK]));
});
