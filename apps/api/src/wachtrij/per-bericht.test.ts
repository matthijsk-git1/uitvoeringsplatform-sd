import { describe, expect, it } from 'vitest';
import { DatabaseOnbereikbaar } from '../gemeente/gemeente-databases.js';
import { perBericht } from './per-bericht.js';

// AUD-043: één bericht met een onverwachte fout houdt de rest van de ronde niet tegen.

describe('elk bericht van een ronde los van de andere', () => {
  it('na een fout gaat de ronde door; de fout komt terug met het bericht, en elk bericht geeft een hartslag', async () => {
    const gedaan: string[] = [];
    let klop = 0;
    const kapot = new TypeError('MERKWOORD');

    const mislukt = await perBericht(
      ['A', 'B', 'C'],
      async (id) => {
        if (id === 'A') throw kapot;
        gedaan.push(id);
      },
      async () => void (klop += 1),
    );

    expect(gedaan).toEqual(['B', 'C']);
    expect(mislukt).toEqual([{ bericht: 'A', fout: kapot }]);
    expect(klop).toBe(3);
  });

  it('is de database weg, dan stopt de ronde: anders wacht elk volgend bericht op een verbinding', async () => {
    const geprobeerd: string[] = [];
    const weg = new DatabaseOnbereikbaar(new Error('ECONNREFUSED'));

    await expect(
      perBericht(
        ['A', 'B'],
        async (id) => {
          geprobeerd.push(id);
          throw weg;
        },
        async () => {},
      ),
    ).rejects.toBe(weg);
    expect(geprobeerd).toEqual(['A']);
  });
});
