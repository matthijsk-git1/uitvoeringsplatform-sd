import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { NAAM_ONTVANGER_MAX, REDEN_DOORSTUREN_MAX, toetsDoorsturing } from './doorsturen.js';

// Wat er bij het doorsturen wordt vastgelegd, voor elk domein gelijk (ADR-0055). Synthetisch.
const FEITEN = { ontvangenOp: kalenderdatum('2027-02-08'), vandaag: kalenderdatum('2027-02-10') };
const GOED = { soort: 'andere gemeente', naar: 'Heuvelstad', dag: '2027-02-10', reden: 'U woont in Heuvelstad.' };

describe('wat de consulent vastlegt bij doorsturen', () => {
  it.each(['andere gemeente', 'andere instantie'])(
    'naar een %s, op elke dag van de ontvangst tot en met vandaag',
    (soort) => {
      for (const dag of ['2027-02-08', ' 2027-02-10 ']) {
        expect(toetsDoorsturing({ ...GOED, soort, dag, naar: ' Heuvelstad ' }, FEITEN)).toEqual({
          geldig: true,
          doorsturing: { soort, naar: 'Heuvelstad', doorgestuurdOp: dag.trim(), reden: GOED.reden },
        });
      }
    },
  );

  it.each([
    [{ soort: 'iemand' }, 'onbekende soort ontvanger'],
    [{ soort: undefined }, 'onbekende soort ontvanger'],
    [{ naar: '  ' }, 'naam van de ontvanger ontbreekt'],
    [{ naar: 'x'.repeat(NAAM_ONTVANGER_MAX + 1) }, 'naam van de ontvanger te lang'],
    [{ dag: 'gisteren' }, 'dag van doorsturen is geen datum'],
    [{ dag: undefined }, 'dag van doorsturen is geen datum'],
    [{ dag: '2027-02-11' }, 'dag van doorsturen in de toekomst'],
    [{ dag: '2027-02-07' }, 'dag van doorsturen voor de ontvangst'],
    [{ reden: ' ' }, 'reden ontbreekt'],
    [{ reden: 'x'.repeat(REDEN_DOORSTUREN_MAX + 1) }, 'reden te lang'],
  ])('%o: %s', (anders, fout) => {
    expect(toetsDoorsturing({ ...GOED, ...anders }, FEITEN)).toEqual({ geldig: false, fout });
  });
});
