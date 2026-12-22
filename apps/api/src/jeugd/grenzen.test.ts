import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// De lagen van de context jeugd (ADR-0002; ADR-0042): het domein en de applicatielaag kennen geen adapter en geen database,
// en het domein alleen domeincode. De grens met de Wmo bewaakt `domeingrenzen.test.ts`. Een test mag wel een nagebootste
// adapter gebruiken.
const hier = import.meta.dirname;

const bestanden = (map: string): string[] =>
  readdirSync(map, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? bestanden(join(map, e.name)) : [join(map, e.name)]))
    .filter((pad) => pad.endsWith('.ts') && !pad.endsWith('.test.ts'));

function overtredingen(laag: string, mag: (pad: string) => boolean): string[] {
  return bestanden(join(hier, laag)).flatMap((pad) =>
    [...readFileSync(pad, 'utf8').matchAll(/from\s+'([^']+)'/g)]
      .map((m) => m[1] ?? '')
      .filter((i) => !mag(i))
      .map((i) => `${pad.slice(hier.length + 1)}: ${i}`),
  );
}

describe('grenzen van jeugd (ADR-0042)', () => {
  it('de applicatielaag importeert geen adapter, geen database en geen framework', () => {
    expect(
      overtredingen('application', (i) => i.startsWith('.') && !/(^|\/)(adapters|database)(\/|$)/.test(i)),
    ).toEqual([]);
  });

  it('het domein importeert alleen domeincode', () => {
    expect(overtredingen('domain', (i) => i.startsWith('./') || /\/domain\//.test(i))).toEqual([]);
  });
});
