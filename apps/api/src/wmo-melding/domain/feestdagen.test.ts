import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BuitenFeestdagentabel, FEESTDAGEN, GEDEKTE_JAREN, geenWerkdagVolgensAtw } from './feestdagen.js';
import { kalenderdatum } from './kalenderdatum.js';

const document = readFileSync(
  new URL('../../../../../docs/context/wmo-melding/feestdagen.md', import.meta.url),
  'utf8',
);

function tabelUitDocument(): [string, string][] {
  const regels = [...document.matchAll(/^\| (\d{4})-(\d{2})-(\d{2}) \| \w+ \| ([^|]+?) \|/gm)];
  return regels
    .filter((r) => GEDEKTE_JAREN.includes(Number(r[1])))
    .map((r) => [`${r[1]}-${r[2]}-${r[3]}`, (r[4] ?? '').trim()]);
}

describe('feestdagentabel', () => {
  it('is in de code precies gelijk aan docs/context/wmo-melding/feestdagen.md voor de gedekte jaren', () => {
    const inCode = [...FEESTDAGEN.entries()].map(([datum, feestdag]) => [datum, feestdag.naam]);

    expect(inCode).toEqual(tabelUitDocument());
    expect(inCode.length).toBeGreaterThan(0);
  });

  it('herkent zaterdag, zondag en feestdag', () => {
    expect(geenWerkdagVolgensAtw(kalenderdatum('2026-12-19'))).toEqual({ soort: 'zaterdag' });
    expect(geenWerkdagVolgensAtw(kalenderdatum('2026-12-20'))).toEqual({ soort: 'zondag' });
    expect(geenWerkdagVolgensAtw(kalenderdatum('2026-05-15'))).toEqual({ soort: 'feestdag', naam: 'Gelijkgesteld' });
    expect(geenWerkdagVolgensAtw(kalenderdatum('2026-12-14'))).toBeNull();
  });

  it('weigert een datum buiten de gedekte jaren', () => {
    expect(() => geenWerkdagVolgensAtw(kalenderdatum('2029-01-02'))).toThrow(BuitenFeestdagentabel);
    expect(() => geenWerkdagVolgensAtw(kalenderdatum('2025-12-31'))).toThrow(BuitenFeestdagentabel);
  });

  it('dekt 2026 tot en met 2028 (optie B, Matthijs 2026-12-06)', () => {
    expect(GEDEKTE_JAREN).toEqual([2026, 2027, 2028]);
    expect(geenWerkdagVolgensAtw(kalenderdatum('2028-01-03'))).toBeNull();
  });

  it('2028: de dagen die van Pasen afhangen rusten op B-053, Hemelvaartsdag ook op B-054', () => {
    const bronnen = (datum: string) => FEESTDAGEN.get(kalenderdatum(datum))?.bronnen;
    expect(bronnen('2028-04-14')).toEqual(['B-006', 'B-053']);
    expect(bronnen('2028-04-17')).toEqual(['B-006', 'B-053']);
    expect(bronnen('2028-05-25')).toEqual(['B-006', 'B-053', 'B-054']);
    expect(bronnen('2028-06-05')).toEqual(['B-006', 'B-053']);
    expect(geenWerkdagVolgensAtw(kalenderdatum('2028-04-14'))).toEqual({ soort: 'feestdag', naam: 'Goede Vrijdag' });
  });
});
