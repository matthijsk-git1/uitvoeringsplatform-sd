// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AF_TE_SLUITEN_TAKEN,
  ANDERE_OUDER_UITKOMSTEN,
  BLOKKADEREDENEN,
  CONTACTMANIEREN,
  TOEWIJZINGSSTANDEN,
  WOONPLAATS_GRONDEN,
  WOONPLAATS_UITKOMSTEN,
} from './bff/jeugd';
import { BEOORDELINGSDELEN, MAX_ONDERDEEL, MAX_VERANTWOORDELIJKE } from './bff/jeugdbeoordeling';
import { EENHEDEN, FREQUENTIES, MOTIVERING_MAX, REDEN_MAX } from './bff/jeugdbesluit';
import { JEUGDDOCUMENTSOORTEN } from './bff/jeugddocumenten';
import { veldfoutBij, waaromNietVaststellen, watOntbreekt } from './jeugdeisen';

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
    // Een taak over de toewijzing draagt haar reden in de naam.
    const redenen = lijst(domein('aanbiedertoewijzing'), 'TOEWIJZINGSREDENEN').map((reden) => `toewijzing: ${reden}`);
    expect(redenen).toHaveLength(8);
    expect(
      lijst(domein('taken'), 'AF_TE_SLUITEN_TAKEN').flatMap((taak) => (taak === 'toewijzing' ? redenen : [taak])),
    ).toEqual([...AF_TE_SLUITEN_TAKEN]);
    expect(lijst(domein('aanbiedertoewijzing'), 'TOEWIJZINGSSTANDEN')).toEqual([...TOEWIJZINGSSTANDEN]);
    const getal = (naam: string) => new RegExp(`export const ${naam} = ([\\d_]+);`).exec(domein('besluit'))?.[1];
    expect([getal('MOTIVERING_MAX'), getal('REDEN_MAX')].map((g) => Number(g?.replace('_', '')))).toEqual([
      MOTIVERING_MAX,
      REDEN_MAX,
    ]);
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

  it('wat er voor een bericht aan de aanbieder mist, heeft elk een eigen zin; de rest staat als veld in een rij', () => {
    const gebreken = lijst(domein('aanbiedertoewijzing'), 'BERICHTGEBREKEN');

    expect(gebreken).toHaveLength(9);
    expect(new Set(gebreken.map((g) => watOntbreekt([g]))).size).toBe(gebreken.length);
    for (const gebrek of gebreken) expect(watOntbreekt([gebrek]), gebrek).not.toMatch(/^Nog niet ingevuld/);
    expect(watOntbreekt(['omvang', 'ouder niet in de BRP', 'motivering'])).toBe(
      'Nog niet ingevuld: omvang, motivering. De BRP kent de ouder niet.',
    );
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
