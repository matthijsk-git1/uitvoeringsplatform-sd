import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type AfgerondeZaak, trajectAntwoord, trajectTotBesluit } from './verloop.js';

// R-086 Hoelang de stappen van een melding duurden (docs/context/wmo-melding/regels.md; ADR-0053).

const d = kalenderdatum;
const consulent = (op: string, metConsulent = true) => ({ op: d(op), metConsulent });
const gewoon: AfgerondeZaak = {
  ontvangenOp: d('2027-02-01'),
  wissels: [consulent('2027-02-03')],
  verslagen: [d('2027-03-01')],
  aanvraagOp: d('2027-03-10'),
  stukken: null,
  aanbiedingen: [{ op: d('2027-03-20'), toetsen: true, toets: { op: d('2027-03-24'), goedgekeurd: true } }],
  vastgesteldOp: d('2027-03-26'),
  bekendOp: d('2027-03-29'),
};
const dagen = (zaak: AfgerondeZaak) => Object.fromEntries(trajectTotBesluit(zaak).dagen);

describe('trajectTotBesluit (R-086)', () => {
  it('GC-298: van de ontvangst tot de brief weg is', () => {
    const zaak: AfgerondeZaak = {
      ontvangenOp: d('2027-02-01'),
      wissels: [consulent('2027-02-03')],
      verslagen: [d('2027-03-01')],
      aanvraagOp: d('2027-03-10'),
      stukken: null,
      aanbiedingen: [{ op: d('2027-03-20'), toetsen: true, toets: { op: d('2027-03-24'), goedgekeurd: true } }],
      vastgesteldOp: d('2027-03-26'),
      bekendOp: d('2027-03-29'),
    };
    const traject = trajectTotBesluit(zaak);
    expect(traject.klaarOp).toBe('2027-03-29');
    expect([...traject.dagen]).toEqual([
      ['toewijzen', 2],
      ['onderzoek', 26],
      ['aanvraag', 9],
      ['voorbereiden', 10],
      ['toetsen', 4],
      ['vaststellen', 2],
      ['versturen', 3],
    ]);
    // Samen de hele doorlooptijd.
    expect([...traject.dagen.values()].reduce((a, b) => a + b, 0)).toBe(56);
  });

  it('GC-299: terugsturen en een ander team tellen bij elkaar op', () => {
    const zaak: AfgerondeZaak = {
      ...gewoon,
      ontvangenOp: d('2027-02-01'),
      wissels: [consulent('2027-02-03'), consulent('2027-02-10', false), consulent('2027-02-15')],
      aanbiedingen: [
        { op: d('2027-03-15'), toetsen: true, toets: { op: d('2027-03-17'), goedgekeurd: false } },
        { op: d('2027-03-20'), toetsen: true, toets: { op: d('2027-03-24'), goedgekeurd: true } },
      ],
    };
    const per = new Map(Object.entries(dagen(zaak)));
    expect(per).toEqual(
      new Map([
        ['toewijzen', 7],
        ['onderzoek', 21],
        ['aanvraag', 9],
        ['voorbereiden', 8],
        ['toetsen', 6],
        ['vaststellen', 2],
        ['versturen', 3],
      ]),
    );
    // Ook met rondes samen de hele doorlooptijd.
    expect([...per.values()].reduce((a, b) => a + b, 0)).toBe(56);
  });

  it('zonder toets, digitaal en zonder verslag', () => {
    const zaak: AfgerondeZaak = {
      ...gewoon,
      verslagen: [d('2027-03-15')],
      aanbiedingen: [{ op: d('2027-03-20'), toetsen: false, toets: null }],
      bekendOp: d('2027-03-26'),
    };
    expect(dagen(zaak)).toEqual({ toewijzen: 2, onderzoek: 35, voorbereiden: 10, vaststellen: 6 });
  });

  it('een andere consulent of een ander team na de bekendmaking telt niet mee', () => {
    const later = [
      { op: d('2027-05-03'), metConsulent: false },
      { op: d('2027-05-10'), metConsulent: true },
    ];
    expect(dagen({ ...gewoon, wissels: [...gewoon.wissels, ...later] })).toEqual(dagen(gewoon));
  });

  it('wachtte de gemeente op een aanvulling, dan telt dat bij de inwoner (R-090 van wmo-aanvraag)', () => {
    const stukken = { gevraagdOp: d('2027-03-12'), einde: d('2027-03-18') };
    expect(dagen({ ...gewoon, stukken })).toMatchObject({ voorbereiden: 4, stukken: 6, toetsen: 4 });
  });

  it('een nieuwe versie van het verslag verandert het wachten op de aanvraag niet', () => {
    expect(dagen({ ...gewoon, verslagen: [d('2027-03-01'), d('2027-03-05')] }).aanvraag).toBe(9);
  });
});

describe('trajectAntwoord (R-086)', () => {
  it('loopt van de bekendmaking tot het akkoord', () => {
    const { klaarOp, dagen: per } = trajectAntwoord(d('2027-03-29'), d('2027-04-05'));
    expect([klaarOp, [...per]]).toEqual(['2027-04-05', [['antwoord', 7]]]);
  });
});
