import { describe, expect, it } from 'vitest';
import { Snelheidslimiet } from './snelheidslimiet.js';

const MINUUT = 60_000;

function opzet(maximaal = 3, opruimenVanaf?: number) {
  let nu = 1_000_000;
  const limiet = new Snelheidslimiet(() => nu, maximaal, MINUUT, opruimenVanaf);
  return { limiet, verstrijk: (ms: number) => void (nu += ms) };
}

describe('snelheidslimiet (dreigingsmodel M4)', () => {
  it('staat het maximum per venster toe en weigert daarna', () => {
    const { limiet } = opzet(3);

    expect([1, 2, 3, 4, 5].map(() => limiet.mag('10.0.0.1'))).toEqual([true, true, true, false, false]);
  });

  it('elke afzender heeft een eigen teller', () => {
    const { limiet } = opzet(1);

    expect(limiet.mag('10.0.0.1')).toBe(true);
    expect(limiet.mag('10.0.0.1')).toBe(false);
    expect(limiet.mag('10.0.0.2')).toBe(true);
  });

  it('na het venster mag het weer', () => {
    const { limiet, verstrijk } = opzet(1);
    limiet.mag('10.0.0.1');
    expect(limiet.mag('10.0.0.1')).toBe(false);

    verstrijk(MINUUT);

    expect(limiet.mag('10.0.0.1')).toBe(true);
  });

  it('noemt de wachttijd tot het venster afloopt', () => {
    const { limiet, verstrijk } = opzet(1);
    limiet.mag('10.0.0.1');
    verstrijk(15_000);

    expect(limiet.wachttijdSeconden('10.0.0.1')).toBe(45);
  });

  it('ruimt verlopen vensters op zodra er veel afzenders zijn, en telt lopende vensters door', () => {
    const { limiet, verstrijk } = opzet(1, 3);
    limiet.mag('a');
    limiet.mag('b');
    verstrijk(MINUUT);
    limiet.mag('c');
    limiet.mag('c');

    // Bij de vierde sleutel ruimt de limiet a en b op; c blijft geweigerd in zijn venster.
    expect(limiet.mag('d')).toBe(true);
    expect(limiet.mag('c')).toBe(false);
  });
});
