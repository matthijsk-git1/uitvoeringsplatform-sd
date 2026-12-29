import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { alsBrpPersoon } from '../../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../../personen/adapters/testinwoners.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import type { Auditspoor } from '../../raadplegingen/domain/raadpleging.js';
import { GeheugenInkomensopslag } from './geheugen-inkomensopslag.testhulp.js';
import { Inkomensraadplegingen } from './inkomensraadplegingen.js';

// R-072 (docs/context/inkomen/regels.md; ADR-0036, ADR-0050): wat Inkomen aan "Wie zag mijn gegevens" geeft, en zijn eigen auditregel (V-I36).
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const KAROLIEN: Inwoner = {
  id: 'sub-karolien',
  gemeente: VLIETDORP,
  rollen: ['inwoner'],
  bsn: parseBsn(TESTINWONERS.karolien.bsn),
};
const SPOOR: Auditspoor = {
  tijdstip: '2027-02-10T09:00:00Z',
  actor: 'IC-1',
  actortype: 'medewerker',
  handeling: 'raadplegen',
  doel: 'bijstand beoordelen',
  objecttype: 'inkomensaanvraag',
  melding: null,
  rolInZaak: null,
  bijstandsaanvraag: { id: 'IA-1', datum: '2027-02-08' },
};

let opslag: GeheugenInkomensopslag;
let bron: Inkomensraadplegingen;
beforeEach(() => {
  opslag = new GeheugenInkomensopslag();
  bron = new Inkomensraadplegingen(opslag);
});
const kent = () =>
  opslag.personen.push({
    ...alsBrpPersoon(TESTINWONERS.karolien),
    id: 'P-1',
    bsn: KAROLIEN.bsn,
    bsnHerkomst: 'digid',
    gegevensHerkomst: 'brp',
  });

describe('de raadplegingen van bijzondere bijstand (R-072)', () => {
  it('V-I36: de regels over de eigen aanvragen, met één auditregel die alleen Inkomen ziet', async () => {
    kent();
    opslag.sporen.set('P-1', [SPOOR]);
    expect(await bron.lees(KAROLIEN)).toEqual({ persoon: 'P-1', sporen: [SPOOR] });
    expect(opslag.audit).toEqual([
      {
        gemeente: VLIETDORP,
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'raadplegen',
          objecttype: 'inkomensraadplegingen',
          objectId: 'P-1',
          doel: 'bijstand zaak volgen',
        },
      },
    ]);
  });

  it('V-I36: zonder aanvraag geen auditregel van Inkomen', async () => {
    kent();
    expect(await bron.lees(KAROLIEN)).toEqual({ persoon: 'P-1', sporen: [] });
    expect(opslag.audit).toEqual([]);
  });

  it('een inwoner die de gemeente niet kent: niets gelezen en geen auditregel', async () => {
    opslag.sporen.set('P-1', [SPOOR]);
    expect(await bron.lees(KAROLIEN)).toBeUndefined();
    expect(opslag.audit).toEqual([]);
  });

  it.each([[['inkomensconsulent']], [['consulent']], [[]]])(
    'zonder de rol inwoner (%j): GeenInwoner',
    async (rollen) => {
      kent();
      opslag.sporen.set('P-1', [SPOOR]);
      await expect(bron.lees({ ...KAROLIEN, rollen })).rejects.toBeInstanceOf(GeenInwoner);
      expect(opslag.audit).toEqual([]);
    },
  );
});
