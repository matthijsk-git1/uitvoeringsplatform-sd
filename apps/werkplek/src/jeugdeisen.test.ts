// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AF_TE_SLUITEN_TAKEN,
  ANDERE_OUDER_UITKOMSTEN,
  BLOKKADEREDENEN,
  CONTACTMANIEREN,
  WOONPLAATS_GRONDEN,
  WOONPLAATS_UITKOMSTEN,
} from './bff/jeugd';
import { BEOORDELINGSDELEN, MAX_ONDERDEEL, MAX_VERANTWOORDELIJKE } from './bff/jeugdbeoordeling';
import { EENHEDEN, FREQUENTIES } from './bff/jeugdbesluit';
import { JEUGDDOCUMENTSOORTEN } from './bff/jeugddocumenten';
import { veldfoutBij, waaromNietVaststellen } from './jeugdeisen';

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
    expect(lijst(domein('woonplaats'), 'WOONPLAATS_UITKOMSTEN')).toEqual([...WOONPLAATS_UITKOMSTEN]);
    expect(lijst(domein('woonplaats'), 'WOONPLAATS_GRONDEN')).toEqual([...WOONPLAATS_GRONDEN]);
    expect(lijst(domein('taken'), 'AF_TE_SLUITEN_TAKEN')).toEqual([...AF_TE_SLUITEN_TAKEN]);
    expect(lijst(domein('besluit'), 'EENHEDEN')).toEqual([...EENHEDEN]);
    expect(lijst(domein('besluit'), 'FREQUENTIES')).toEqual([...FREQUENTIES]);
    expect(beoordeling).toContain(`export const MAX_ONDERDEEL = ${MAX_ONDERDEEL};`);
    expect(beoordeling).toContain(`export const MAX_VERANTWOORDELIJKE = ${MAX_VERANTWOORDELIJKE};`);
    for (const deel of BEOORDELINGSDELEN) expect(beoordeling).toContain(`['${deel}', `);
  });

  it('elke invoerfout over de andere ouder, de blokkade en de woonplaats heeft een tekst bij een veld', () => {
    const fouten = [domein('andere-ouder'), domein('blokkade'), domein('woonplaats')].flatMap((bron) =>
      [...bron.matchAll(/(?:fout\(|fout: )'([^']+)'/g)].map((m) => m[1] ?? ''),
    );

    expect(fouten.length).toBeGreaterThan(5);
    for (const fout of fouten) expect(veldfoutBij(fout), fout).toBeDefined();
    for (const reden of ['iets nieuws', '', 'toString', 'constructor']) expect(veldfoutBij(reden)).toBeUndefined();
  });

  it('elke reden waarom een besluit niet kan worden vastgesteld, heeft een eigen zin', () => {
    const redenen = (bestand: string, type: string) =>
      [...(new RegExp(`export type ${type} =([^;]*);`).exec(domein(bestand))?.[1] ?? '').matchAll(/'([^']+)'/g)].map(
        (m) => m[1] ?? '',
      );
    const alle = [
      ...redenen('besluit', 'RedenNietVaststellen'),
      ...redenen('andere-ouder', 'RedenAndereOuder'),
      ...redenen('woonplaats', 'RedenWoonplaats'),
    ];

    expect(alle.length).toBe(11);
    expect(new Set(alle.map(waaromNietVaststellen)).size).toBe(alle.length);
    for (const reden of alle) expect(waaromNietVaststellen(reden), reden).not.toBe(waaromNietVaststellen('x'));
  });
});
