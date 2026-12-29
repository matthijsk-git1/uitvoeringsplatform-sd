import { expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { geldendeVersie } from '../domain/verdeelregel.js';
import { regelversie } from '../domain/verdeelregel.testhulp.js';
import { alsVersie, type Geheugenregel, GeheugenVerdeelopslag } from './geheugen-verdeelopslag.testhulp.js';
import { MeldingVerdelen } from './melding-verdelen.js';

// R-076 en R-009 Verdelen met een regel die op een dag ingaat (ADR-0052, aanvulling 2026-12-29). Synthetisch.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);

it('GC-269: een regel geldt vanaf zijn ingangsdag, de laatste vastlegging van die dag telt, en wat is ingetrokken niet', async () => {
  const opslag = new GeheugenVerdeelopslag();
  const wijken = new Map<string, string>();
  const regels: Geheugenregel[] = [
    { ...regelversie(1, 'wijk', null), soort: 'wijk', wijken, team: 'noord' },
    { ...regelversie(2, 'caseload', '2027-03-01'), soort: 'caseload', team: 'noord' },
    { ...regelversie(3, 'geen', '2027-03-01'), soort: 'geen', team: 'noord' },
    { ...regelversie(4, 'caseload', '2027-04-01'), soort: 'caseload', team: 'noord' },
    { ...regelversie(5, 'geen', '2027-05-01'), soort: 'geen', team: 'noord' },
    { ...regelversie(6, 'geen', '2027-05-01', true), soort: 'geen', team: 'noord' },
  ];
  opslag.regels = regels;
  opslag.teamleden = [{ team: 'noord', medewerker: 'u-daan', rol: 'consulent' }];
  opslag.meldingen = [
    {
      id: 'M-maart',
      meldingsdatum: '2027-03-15',
      team: 'noord',
      wijkcode: null,
      toegewezenAan: null,
      status: 'nieuw',
    },
  ];

  const op = (dag: string) => geldendeVersie(regels.map(alsVersie), kalenderdatum(dag));
  expect(op('2027-02-28')).toMatchObject({ versie: 1, soort: 'wijk' });
  expect(op('2027-03-01')).toMatchObject({ versie: 3, soort: 'geen' });
  expect(op('2027-04-01')).toMatchObject({ versie: 4, soort: 'caseload' });
  expect(op('2027-05-01')).toMatchObject({ versie: 4, soort: 'caseload' });

  const verdeelOm = (tijdstip: string) => new MeldingVerdelen(opslag, () => tijdstip).verdeel(vlietdorp, 'M-maart');
  expect((await verdeelOm('2027-03-15T09:00:00.000Z')).uitkomst).toBe('geen verdeelregel');
  expect(opslag.meldingen[0]?.toegewezenAan).toBeNull();
  expect(opslag.audit).toEqual([]);
  // Vijf voor twaalf 's avonds op 31 maart in Nederland is nog niet de ingangsdag; vijf over twaalf wel, ook al is het in UTC nog 31 maart.
  expect((await verdeelOm('2027-03-31T21:55:00.000Z')).uitkomst).toBe('geen verdeelregel');
  expect((await verdeelOm('2027-03-31T22:05:00.000Z')).uitkomst).toBe('verdeeld');
  expect(opslag.meldingen[0]?.toegewezenAan).toBe('u-daan');
  expect(opslag.toewijzingen).toMatchObject([{ consulent: 'u-daan', verdeelregel: { id: 'VR-N1', versie: 4 } }]);
});
