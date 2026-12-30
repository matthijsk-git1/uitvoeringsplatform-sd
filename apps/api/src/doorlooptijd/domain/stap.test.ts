import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { laatsteDag, plekOp, vatPlekkenSamen } from './stap.js';

// R-083 van wmo-melding: tellen en samenvatten, voor elk domein gelijk (ADR-0053).

const d = kalenderdatum;

describe('plekOp', () => {
  it('telt kalenderdagen, en de dag waarop de stap begint als nul', () => {
    const sinds = d('2027-03-27');
    expect(plekOp({ stap: 'a', sinds }, d('2027-03-27'))).toEqual({ stap: 'a', dagen: 0 });
    // Over de overgang naar de zomertijd van 28 maart 2027 heen.
    expect(plekOp({ stap: 'a', sinds }, d('2027-03-31')).dagen).toBe(4);
    expect(plekOp({ stap: 'a', sinds }, d('2027-03-01')).dagen).toBe(0);
  });
});

describe('laatsteDag', () => {
  it('neemt de laatste, en slaat over wat er niet is', () => {
    expect(laatsteDag(d('2027-03-02'))).toBe('2027-03-02');
    expect(laatsteDag(d('2027-03-02'), null, d('2027-03-05'), d('2027-03-01'))).toBe('2027-03-05');
  });
});

describe('vatPlekkenSamen', () => {
  it('elke stap op volgorde, ook een lege, met de langst wachtende', () => {
    const plekken = [
      { stap: 'b', dagen: 3 },
      { stap: 'b', dagen: 12 },
    ] as const;
    expect(vatPlekkenSamen(['a', 'b'], { a: 'x', b: 'y' }, plekken)).toEqual([
      { stap: 'a', wachtOp: 'x', aantal: 0, langstWachtend: null },
      { stap: 'b', wachtOp: 'y', aantal: 2, langstWachtend: 12 },
    ]);
  });
});
