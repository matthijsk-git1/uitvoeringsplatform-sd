import { expect, it } from 'vitest';
import { GEEN_ZAAK } from '../../../archief/adapters/database/bewaring-opslag.js';
import { OBJECTTYPES_VAN_HET_DOSSIER } from './jeugddossier-opslag.js';

// R-046: een objecttype dat niet meetelt, maakt de vroegste dag van vernietigen te vroeg. De test op de audit in
// `archief/bewaring.integratie.test.ts` eist dat elk objecttype in een van de lijsten staat; deze dat Jeugd ze allemaal kent.
it('elk objecttype van Jeugd telt mee voor het dossier', () => {
  expect([...OBJECTTYPES_VAN_HET_DOSSIER].sort()).toEqual(GEEN_ZAAK.filter((o) => o.startsWith('jeugd')).sort());
});
