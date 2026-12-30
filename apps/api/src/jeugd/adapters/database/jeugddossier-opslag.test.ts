import { expect, it } from 'vitest';
import { GEEN_ZAAK } from '../../../archief/adapters/database/bewaring-opslag.js';
import { OBJECTTYPES_VAN_HET_DOSSIER } from './jeugddossier-opslag.js';

// R-046: een objecttype dat niet meetelt, maakt de vroegste dag van vernietigen te vroeg. De test op de audit in
// `archief/bewaring.integratie.test.ts` eist dat elk objecttype in een van de lijsten staat; deze dat Jeugd ze allemaal kent.
// Een jeugdproduct is inrichting van de gemeente (R-050) en hoort bij geen dossier; `jeugdraadplegingen` is de ouder die "Wie zag mijn gegevens"
// bekeek (R-024 van wmo-melding), een regel over de ouder en niet over één aanvraag.
it('elk objecttype van Jeugd telt mee voor het dossier', () => {
  const geenDossier: readonly string[] = ['jeugdproduct', 'jeugdraadplegingen'];
  const vanJeugd = GEEN_ZAAK.filter((o) => o.startsWith('jeugd') && !geenDossier.includes(o));
  expect([...OBJECTTYPES_VAN_HET_DOSSIER].sort()).toEqual(vanJeugd.sort());
});
