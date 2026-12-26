import { describe, expect, it } from 'vitest';
import { leesBedrag, toonBedrag } from './bedrag';

describe('een bedrag dat de inwoner intypt', () => {
  it.each([
    ['1448,05', 144_805],
    ['1.448,05', 144_805],
    ['€ 1.448,05', 144_805],
    ['1448.05', 144_805],
    [' 1448 ', 144_800],
    ['1.448', 144_800],
    ['1448,5', 144_850],
    ['0', 0],
    ['1.234.567,89', 123_456_789],
    ['21474836,47', 2_147_483_647],
  ])('%s', (tekst, centen) => {
    expect(leesBedrag(tekst)).toBe(centen);
  });

  it.each(['', 'niets', '-5', '1448,055', '14.48,05', '1,448.05', '21474836,48', '12 euro'])(
    'geen bedrag: "%s"',
    (tekst) => {
      expect(leesBedrag(tekst)).toBeNull();
    },
  );

  it('toont centen als euro’s', () => {
    expect(toonBedrag(826_500).replace(/\s/g, ' ')).toBe('€ 8.265,00');
  });
});
