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
    expect(() => geenWerkdagVolgensAtw(kalenderdatum('2028-01-03'))).toThrow(BuitenFeestdagentabel);
    expect(() => geenWerkdagVolgensAtw(kalenderdatum('2025-12-31'))).toThrow(BuitenFeestdagentabel);
  });
});
