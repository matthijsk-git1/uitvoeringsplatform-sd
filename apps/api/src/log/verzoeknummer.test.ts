import { describe, expect, it } from 'vitest';
import { huidigVerzoek, metVerzoeknummer, nieuwVerzoeknummer, verzoeknummerUit } from './verzoeknummer.js';

// Het verzoeknummer (AUD-009; ADR-0003, aanvulling 2026-12-25): willekeurig, kort genoeg om door te geven, en nooit te verwarren met een BSN.

describe('het verzoeknummer', () => {
  it('drie keer vier tekens, zonder I, L, O en U, en elke keer anders', () => {
    const nummers = Array.from({ length: 500 }, nieuwVerzoeknummer);
    for (const nummer of nummers) expect(nummer).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){2}$/);
    expect(new Set(nummers).size).toBe(500);
    // Een BSN is negen cijfers op een rij; dat kan hier nooit staan.
    expect(nummers.join(' ')).not.toMatch(/[0-9]{5}/);
  });

  it('neemt een geldig nummer over van de BFF', () => {
    expect(verzoeknummerUit('7K2M-Q9XD-4TWH')).toBe('7K2M-Q9XD-4TWH');
  });

  it.each([
    undefined,
    '',
    '123456782',
    '7k2m-q9xd-4twh',
    '7K2M-Q9XD-4TWH ',
    '7K2M-Q9XD-4TWH\n{"x":1}',
    ['7K2M-Q9XD-4TWH'],
  ])('maakt een eigen nummer bij %j', (kop) => {
    const nummer = verzoeknummerUit(kop);
    expect(nummer).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    expect(nummer).not.toBe('7K2M-Q9XD-4TWH');
  });

  it('alleen binnen het verzoek; twee tegelijk lopen niet door elkaar', async () => {
    const wacht = (nummer: string, ms: number) =>
      metVerzoeknummer(nummer, async () => {
        await new Promise((klaar) => setTimeout(klaar, ms));
        return huidigVerzoek();
      });
    expect(await Promise.all([wacht('AAAA-AAAA-AAAA', 5), wacht('BBBB-BBBB-BBBB', 1)])).toEqual([
      'AAAA-AAAA-AAAA',
      'BBBB-BBBB-BBBB',
    ]);
    expect(huidigVerzoek()).toBeUndefined();
  });
});
