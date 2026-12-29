import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { type Geheugenmelding, GeheugenVerdeelopslag } from './geheugen-verdeelopslag.testhulp.js';
import { MeldingVerdelen } from './melding-verdelen.js';

// R-081 De wijk bij het adres van een nieuwe melding (ADR-0027, aanvulling 2026-12-29). De adressen horen bij de openbare testpersonen van de BRP; de
// wijkcodes zijn verzonnen.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const NU = '2026-12-29T09:00:00.000Z';

let opslag: GeheugenVerdeelopslag;
const nieuw = (id: string, deel: Partial<Geheugenmelding> = {}): Geheugenmelding => ({
  id,
  meldingsdatum: '2026-12-29',
  team: 'T-V1',
  wijkcode: null,
  wijkuitkomst: null,
  toegewezenAan: null,
  status: 'nieuw',
  ...deel,
});
const verdeel = (id: string) => new MeldingVerdelen(opslag, () => NU).verdeel(vlietdorp, id);
const wijkVan = (id: string) => {
  const m = opslag.meldingen.find((x) => x.id === id);
  return [m?.wijkcode, m?.wijkuitkomst];
};
const auditVan = (id: string) => opslag.audit.map((a) => a.regel).filter((r) => r.objectId === id);

beforeEach(() => {
  opslag = new GeheugenVerdeelopslag();
  opslag.adreswijken = new Map([
    ['2511CA 21', '051801'],
    ['2511CA 49', '051802'],
  ]);
  opslag.meldingen = ['M-1', 'M-2', 'M-3', 'M-4'].map((id) => nieuw(id));
  opslag.adressen = new Map([
    ['M-1', { postcode: '2511CA', huisnummer: '21a' }],
    ['M-2', { postcode: '2511CA', huisnummer: '49' }],
    ['M-3', { postcode: '1102DS', huisnummer: '550' }],
  ]);
});

describe('de wijk bij het adres (R-081)', () => {
  it('GC-284: de wijk hoort bij postcode en huisnummer; zonder adres, of buiten de tabel, blijft ze onbekend', async () => {
    for (const id of ['M-1', 'M-2', 'M-3', 'M-4'])
      expect(await verdeel(id)).toEqual({ melding: id, uitkomst: 'geen verdeelregel' });

    expect(wijkVan('M-1')).toEqual(['051801', 'gevonden']);
    expect(wijkVan('M-2')).toEqual(['051802', 'gevonden']);
    expect(wijkVan('M-3')).toEqual([null, 'adres niet in de tabel']);
    expect(wijkVan('M-4')).toEqual([null, 'geen adres']);
    for (const id of ['M-1', 'M-2', 'M-3', 'M-4'])
      expect(auditVan(id)).toEqual([
        {
          actor: 'verdelen',
          actortype: 'systeem',
          handeling: 'wijk opzoeken',
          objecttype: 'melding',
          objectId: id,
          doel: 'werk verdelen',
        },
      ]);
  });

  it('GC-285: zonder ingelezen tabel gebruikt het systeem het adres niet, en gaat de melding gewoon door', async () => {
    opslag.adreswijken = undefined;
    opslag.regels = [{ id: 'VR-1', versie: 1, team: 'T-V1', soort: 'caseload' }];
    opslag.teamleden = [{ team: 'T-V1', medewerker: 'C-15', rol: 'consulent' }];

    await verdeel('M-1');

    expect(wijkVan('M-1')).toEqual([null, 'geen wijktabel']);
    expect(opslag.meldingen[0]?.toegewezenAan).toBe('C-15');
    expect(auditVan('M-1').map((r) => r.handeling)).toEqual(['toewijzen']);
  });

  it('zoekt één keer: een tweede ronde verandert niets, ook niet als de tabel intussen anders is', async () => {
    await verdeel('M-1');
    await verdeel('M-3');
    opslag.adreswijken = new Map([
      ['2511CA 21', '051899'],
      ['1102DS 550', '051899'],
    ]);
    await verdeel('M-1');
    await verdeel('M-3');

    expect(wijkVan('M-1')).toEqual(['051801', 'gevonden']);
    expect(wijkVan('M-3')).toEqual([null, 'adres niet in de tabel']);
    expect(auditVan('M-1')).toHaveLength(1);
  });

  it('de verdeelregel van het team gebruikt de wijk die net is gevonden', async () => {
    opslag.regels = [{ id: 'VR-1', versie: 1, team: 'T-V1', soort: 'wijk', wijken: new Map([['051801', 'C-15']]) }];
    opslag.teamleden = [{ team: 'T-V1', medewerker: 'C-15', rol: 'consulent' }];

    await verdeel('M-1');

    expect(opslag.meldingen[0]?.toegewezenAan).toBe('C-15');
    expect(auditVan('M-1').map((r) => r.handeling)).toEqual(['wijk opzoeken', 'toewijzen']);
  });

  it('een zaak die al bij iemand ligt of niet meer nieuw is, blijft zoals ze is', async () => {
    opslag.meldingen = [nieuw('M-1', { toegewezenAan: 'C-15' }), nieuw('M-2', { status: 'in behandeling' })];
    await verdeel('M-1');
    await verdeel('M-2');
    expect([wijkVan('M-1'), wijkVan('M-2')]).toEqual([
      [null, null],
      [null, null],
    ]);
    expect(opslag.audit).toEqual([]);
  });

  it('mislukt het verdelen daarna, dan gaat ook de wijk terug en zoekt de volgende ronde opnieuw', async () => {
    opslag.regels = [{ id: 'VR-1', versie: 1, team: 'T-V1', soort: 'caseload' }];
    const consulenten = opslag.teamleden;
    Object.defineProperty(opslag, 'teamleden', {
      configurable: true,
      get: () => {
        throw new Error('synthetische fout');
      },
    });
    await expect(verdeel('M-1')).rejects.toThrow('synthetische fout');
    expect(wijkVan('M-1')).toEqual([null, null]);
    expect(opslag.audit).toEqual([]);

    Object.defineProperty(opslag, 'teamleden', { configurable: true, writable: true, value: consulenten });
    await verdeel('M-1');
    expect(wijkVan('M-1')).toEqual(['051801', 'gevonden']);
  });
});
