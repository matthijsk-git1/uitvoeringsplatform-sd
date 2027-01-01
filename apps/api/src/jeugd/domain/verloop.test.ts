import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type AfgerondeAanvraag, trajectAntwoord, trajectTotBesluit } from './verloop.js';

// R-084 Hoelang de stappen van een aanvraag jeugdhulp duurden (docs/context/jeugd/regels.md; ADR-0053).

const d = kalenderdatum;

describe('het verloop van een aanvraag jeugdhulp (R-084)', () => {
  it('GC-300: van de ontvangst tot het antwoord van de aanbieder, met een keer terugsturen', () => {
    const zaak: AfgerondeAanvraag = {
      ontvangenOp: d('2027-02-08'),
      wissels: [{ op: d('2027-02-10'), metConsulent: true }],
      aanbiedingen: [
        { op: d('2027-03-08'), teruggestuurdOp: d('2027-03-11') },
        { op: d('2027-03-15'), teruggestuurdOp: null },
      ],
      stukken: null,
      vastgesteldOp: d('2027-03-17'),
      bekendOp: d('2027-03-18'),
    };
    const { klaarOp, dagen } = trajectTotBesluit(zaak);
    expect(klaarOp).toBe('2027-03-18');
    expect([...dagen]).toEqual([
      ['toewijzen', 2],
      ['voorbereiden', 30],
      ['vaststellen', 5],
      ['versturen', 1],
    ]);
    expect([...dagen.values()].reduce((a, b) => a + b, 0)).toBe(38);
    const antwoord = trajectAntwoord(zaak.bekendOp, d('2027-03-25'));
    expect([antwoord.klaarOp, [...antwoord.dagen]]).toEqual(['2027-03-25', [['antwoord', 7]]]);
  });

  it('een digitaal besluit heeft geen dagen in versturen', () => {
    const dag = d('2027-03-08');
    const zaak: AfgerondeAanvraag = {
      ontvangenOp: d('2027-02-08'),
      wissels: [],
      aanbiedingen: [{ op: dag, teruggestuurdOp: null }],
      stukken: null,
      vastgesteldOp: dag,
      bekendOp: dag,
    };
    expect(Object.fromEntries(trajectTotBesluit(zaak).dagen)).toEqual({ voorbereiden: 28, vaststellen: 0 });
    // R-094: een week daarvan wachtte de gemeente op een aanvulling.
    const gewacht = { ...zaak, stukken: { gevraagdOp: d('2027-02-15'), einde: d('2027-02-22') } };
    expect(Object.fromEntries(trajectTotBesluit(gewacht).dagen)).toEqual({
      voorbereiden: 21,
      stukken: 7,
      vaststellen: 0,
    });
  });
});
