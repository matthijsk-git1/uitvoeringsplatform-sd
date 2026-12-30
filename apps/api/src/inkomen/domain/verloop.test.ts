import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type AfgerondeAanvraag, trajectBetaling, trajectTotBesluit } from './verloop.js';

// R-085 Hoelang de stappen van een aanvraag bijzondere bijstand duurden (docs/context/inkomen/regels.md; ADR-0053).

const d = kalenderdatum;

describe('het verloop van een aanvraag bijzondere bijstand (R-085)', () => {
  it('V-I38: van de ontvangst tot de betaling, met een vraag om stukken', () => {
    const zaak: AfgerondeAanvraag = {
      ontvangenOp: d('2027-02-08'),
      eersteConsulentOp: d('2027-02-09'),
      stukken: { gevraagdOp: d('2027-02-15'), einde: d('2027-02-24') },
      aanbiedingen: [{ op: d('2027-03-05'), teruggestuurdOp: null }],
      vastgesteldOp: d('2027-03-08'),
      bekendOp: d('2027-03-10'),
    };
    const { klaarOp, dagen } = trajectTotBesluit(zaak);
    expect(klaarOp).toBe('2027-03-10');
    expect([...dagen]).toEqual([
      ['toewijzen', 1],
      ['voorbereiden', 15],
      ['stukken', 9],
      ['vaststellen', 3],
      ['versturen', 2],
    ]);
    expect([...dagen.values()].reduce((a, b) => a + b, 0)).toBe(30);
    const betaling = trajectBetaling(zaak.bekendOp, d('2027-03-15'));
    expect([betaling.klaarOp, [...betaling.dagen]]).toEqual(['2027-03-15', [['betalen', 5]]]);
  });
});
