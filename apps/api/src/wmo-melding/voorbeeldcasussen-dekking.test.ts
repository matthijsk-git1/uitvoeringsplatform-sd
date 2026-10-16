import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Elke golden case heeft een test met het GC-nummer vooraan in de naam. Dit bestand leest
// alleen; de golden cases zijn alleen-lezen voor de agent.
const map = new URL('../../../../docs/context/wmo-melding/golden-cases/', import.meta.url);
const hier = new URL('./', import.meta.url);

const casussen = readdirSync(map)
  .map((naam) => /^(GC-\d{3})-/.exec(naam)?.[1])
  .filter((id): id is string => id !== undefined)
  .sort();

const testteksten = readdirSync(fileURLToPath(hier), { recursive: true, encoding: 'utf8' })
  .filter((pad) => pad.endsWith('.test.ts') && !pad.endsWith('voorbeeldcasussen-dekking.test.ts'))
  .map((pad) => readFileSync(new URL(pad, hier), 'utf8'))
  .join('\n');

describe('dekking van de golden cases', () => {
  it('vindt golden cases', () => {
    expect(casussen.length).toBeGreaterThan(0);
  });

  it.each(casussen)('%s heeft een test met dat nummer vooraan in de naam', (id) => {
    expect(testteksten).toMatch(new RegExp(`it\\(\\s*'${id}: `));
  });
});
