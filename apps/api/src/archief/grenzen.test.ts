import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// De context archief komt alleen via poorten bij wmo-melding en wmo-aanvraag (ADR-0040, optie 4A): het domein en de
// applicatielaag importeren geen adapter, van geen enkele module, en geen tabel. Alleen de eigen adapters en de
// module (de samenstelling) kennen de adapters van de andere modules.
const hier = import.meta.dirname;

function bestanden(map: string): string[] {
  return readdirSync(map, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? bestanden(join(map, e.name)) : e.name.endsWith('.ts') ? [join(map, e.name)] : [],
  );
}

const imports = (pad: string): string[] =>
  [...readFileSync(pad, 'utf8').matchAll(/from\s+'([^']+)'/g)].map((m) => m[1] ?? '');

describe('grenzen van archief (ADR-0040)', () => {
  it.each(['domain', 'application'])('%s importeert geen adapter en geen databaseschema', (laag) => {
    const fout = bestanden(join(hier, laag)).flatMap((pad) =>
      imports(pad)
        .filter((i) => /(^|\/)adapters(\/|$)/.test(i) || /(^|\/)database\//.test(i))
        .map((i) => `${pad.slice(hier.length + 1)}: ${i}`),
    );

    expect(fout).toEqual([]);
  });

  it('het domein importeert alleen domeincode', () => {
    const fout = bestanden(join(hier, 'domain'))
      .filter((pad) => !pad.endsWith('.test.ts'))
      .flatMap((pad) =>
        imports(pad)
          .filter((i) => !i.startsWith('./') && !/\/domain\//.test(i))
          .map((i) => `${pad.slice(hier.length + 1)}: ${i}`),
      );

    expect(fout).toEqual([]);
  });

  it('wmo-melding en wmo-aanvraag kennen archief niet; alleen de samenstelling in wmo-melding.module.ts', () => {
    const fout = ['wmo-melding', 'wmo-aanvraag'].flatMap((module) =>
      bestanden(join(hier, '..', module))
        .filter((pad) => !pad.endsWith('wmo-melding.module.ts'))
        .flatMap((pad) =>
          imports(pad)
            .filter((i) => /(^|\/)archief\//.test(i))
            .map((i) => `${module}: ${pad.slice(join(hier, '..', module).length + 1)}: ${i}`),
        ),
    );

    expect(fout).toEqual([]);
  });
});
