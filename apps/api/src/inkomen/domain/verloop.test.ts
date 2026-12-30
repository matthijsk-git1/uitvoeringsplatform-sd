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

  describe('een vraag om stukken naast een aangeboden besluit', () => {
    const dagen = (
      gevraagdOp: string,
      einde: string,
      ...aanbiedingen: readonly (readonly [string, string | null])[]
    ): Record<string, number> =>
      Object.fromEntries(
        trajectTotBesluit({
          ontvangenOp: d('2027-03-01'),
          eersteConsulentOp: d('2027-03-01'),
          stukken: { gevraagdOp: d(gevraagdOp), einde: d(einde) },
          aanbiedingen: aanbiedingen.map(([op, terug]) => ({
            op: d(op),
            teruggestuurdOp: terug === null ? null : d(terug),
          })),
          vastgesteldOp: d('2027-03-25'),
          bekendOp: d('2027-03-25'),
        }).dagen,
      );

    it('na het terugsturen: het eerste aanbod houdt zijn eigen dagen', () => {
      expect(dagen('2027-03-10', '2027-03-15', ['2027-03-05', '2027-03-08'], ['2027-03-20', null])).toEqual({
        voorbereiden: 11,
        vaststellen: 8,
        stukken: 5,
      });
    });

    it('op de dag van het terugsturen begint het wachten op de inwoner', () => {
      expect(dagen('2027-03-08', '2027-03-15', ['2027-03-05', '2027-03-08'], ['2027-03-20', null])).toEqual({
        voorbereiden: 9,
        vaststellen: 8,
        stukken: 7,
      });
    });

    it('aangeboden terwijl de vraag nog loopt: dan ligt het bij de besluitvormer, en na terugsturen weer bij de inwoner', () => {
      expect(dagen('2027-03-04', '2027-03-15', ['2027-03-06', '2027-03-09'], ['2027-03-20', null])).toEqual({
        voorbereiden: 8,
        vaststellen: 8,
        stukken: 8,
      });
    });
  });
});
