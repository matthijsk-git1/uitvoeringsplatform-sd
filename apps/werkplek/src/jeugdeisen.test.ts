// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ANDERE_OUDER_UITKOMSTEN, BLOKKADEREDENEN, CONTACTMANIEREN } from './bff/jeugd';
import { BEOORDELINGSDELEN, MAX_ONDERDEEL, MAX_VERANTWOORDELIJKE } from './bff/jeugdbeoordeling';
import { JEUGDDOCUMENTSOORTEN } from './bff/jeugddocumenten';
import { veldfoutBij } from './jeugdeisen';

// De keuzes en grenzen van de werkplek zijn die van de API. Als tekst gelezen, niet geïmporteerd: de werkplek hangt niet aan
// de code van de API.
const domein = (bestand: string) =>
  readFileSync(new URL(`../../api/src/jeugd/domain/${bestand}.ts`, import.meta.url), 'utf8');

/** De waarden tussen aanhalingstekens in `export const <naam> = [...]`. */
const lijst = (bron: string, naam: string): string[] =>
  [...(new RegExp(`export const ${naam} = \\[([^\\]]*)\\]`).exec(bron)?.[1] ?? '').matchAll(/'([^']*)'/g)].map(
    (m) => m[1] ?? '',
  );

describe('de keuzes en grenzen van Jeugd in de werkplek', () => {
  it('zijn die van de API', () => {
    const ouder = domein('andere-ouder');
    const beoordeling = domein('beoordeling');

    expect(lijst(ouder, 'ANDERE_OUDER_UITKOMSTEN')).toEqual([...ANDERE_OUDER_UITKOMSTEN]);
    expect(lijst(ouder, 'CONTACTMANIEREN')).toEqual([...CONTACTMANIEREN]);
    expect(lijst(domein('blokkade'), 'BLOKKADEREDENEN')).toEqual([...BLOKKADEREDENEN]);
    expect(lijst(domein('document'), 'JEUGDDOCUMENTSOORTEN')).toEqual([...JEUGDDOCUMENTSOORTEN]);
    expect(beoordeling).toContain(`export const MAX_ONDERDEEL = ${MAX_ONDERDEEL};`);
    expect(beoordeling).toContain(`export const MAX_VERANTWOORDELIJKE = ${MAX_VERANTWOORDELIJKE};`);
    for (const deel of BEOORDELINGSDELEN) expect(beoordeling).toContain(`['${deel}', `);
  });

  it('elke invoerfout over de andere ouder en de blokkade heeft een tekst bij een veld', () => {
    const fouten = [domein('andere-ouder'), domein('blokkade')].flatMap((bron) =>
      [...bron.matchAll(/(?:fout\(|fout: )'([^']+)'/g)].map((m) => m[1] ?? ''),
    );

    expect(fouten.length).toBeGreaterThan(5);
    for (const fout of fouten) expect(veldfoutBij(fout), fout).toBeDefined();
    for (const reden of ['iets nieuws', '', 'toString', 'constructor']) expect(veldfoutBij(reden)).toBeUndefined();
  });
});
