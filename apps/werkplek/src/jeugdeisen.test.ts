// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AF_TE_SLUITEN_TAKEN,
  ANDERE_OUDER_UITKOMSTEN,
  BERICHTAANLEIDINGEN,
  BESLUITSTANDEN,
  BLOKKADEREDENEN,
  CONTACTMANIEREN,
  DOSSIERPUNTEN,
  GEZAGSANTWOORDEN,
  JEUGDSTANDEN,
  JEUGDTAKEN,
  TAKEN_DIE_VANZELF_VERDWIJNEN,
  REDENEN_ANDERE_OUDER,
  REDENEN_WOONPLAATS,
  TOEWIJZINGSSTANDEN,
  WOONPLAATS_GRONDEN,
  WOONPLAATS_UITKOMSTEN,
} from './bff/jeugd';
import { BEOORDELINGSDELEN, MAX_ONDERDEEL, MAX_VERANTWOORDELIJKE } from './bff/jeugdbeoordeling';
import { EENHEDEN, FREQUENTIES, MOTIVERING_MAX, REDEN_MAX } from './bff/jeugdbesluit';
import { PRODUCTSTANDEN, REDENEN_ZONDER_ZAAK, TOETSTOELICHTING_MAX } from './bff/jeugdverwijzing';
import {
  GEZAGSVASTSTELLINGEN,
  JEUGDWEGEN,
  REDENEN_BUITEN_DEZE_RONDE,
  REDENEN_GEZAG,
  REDENEN_VERWIJZINGSTOETS,
  TOETSVRAGEN,
  VERWIJZERTYPES,
} from './bff/verwijzing';
import { INTREKWEGEN } from './bff/intrekking';
import { JEUGDDOCUMENTSOORTEN } from './bff/jeugddocumenten';
import { intrekveldfout } from './Intrekformulier';
import { veldfoutBij, waaromNietIntrekken, waaromNietVaststellen, watOntbreekt } from './jeugdeisen';

// De keuzes en grenzen van de werkplek zijn die van de API. Als tekst gelezen, niet geïmporteerd: de werkplek hangt niet aan
// de code van de API.
const api = (pad: string) => readFileSync(new URL(`../../api/src/${pad}.ts`, import.meta.url), 'utf8');
const domein = (bestand: string) => api(`jeugd/domain/${bestand}`);

/** De waarden tussen aanhalingstekens in `export const <naam> = [...]`. */
const lijst = (bron: string, naam: string): string[] =>
  [...(new RegExp(`export const ${naam} = \\[([^\\]]*)\\]`).exec(bron)?.[1] ?? '').matchAll(/'([^']*)'/g)].map(
    (m) => m[1] ?? '',
  );

/** De waarden tussen aanhalingstekens in `export type <naam> = ...;`. */
const typewaarden = (bron: string, type: string): string[] =>
  [...(new RegExp(`export type ${type} =([^;]*);`).exec(bron)?.[1] ?? '').matchAll(/'([^']+)'/g)].map(
    (m) => m[1] ?? '',
  );

describe('de keuzes en grenzen van Jeugd in de werkplek', () => {
  it('zijn die van de API', () => {
    const ouder = domein('andere-ouder');
    const beoordeling = domein('beoordeling');
    const bericht = api('berichtenverkeer/domain/toewijzingsbericht');

    expect(lijst(ouder, 'ANDERE_OUDER_UITKOMSTEN')).toEqual([...ANDERE_OUDER_UITKOMSTEN]);
    expect(lijst(ouder, 'CONTACTMANIEREN')).toEqual([...CONTACTMANIEREN]);
    expect(lijst(domein('blokkade'), 'BLOKKADEREDENEN')).toEqual([...BLOKKADEREDENEN]);
    expect(lijst(domein('document'), 'JEUGDDOCUMENTSOORTEN')).toEqual([...JEUGDDOCUMENTSOORTEN]);
    expect(lijst(domein('woonplaats'), 'WOONPLAATS_UITKOMSTEN')).toEqual([...WOONPLAATS_UITKOMSTEN]);
    expect(lijst(domein('woonplaats'), 'WOONPLAATS_GRONDEN')).toEqual([...WOONPLAATS_GRONDEN]);
    // Een taak over de toewijzing draagt haar reden in de naam.
    const redenen = lijst(domein('aanbiedertoewijzing'), 'TOEWIJZINGSREDENEN').map((reden) => `toewijzing: ${reden}`);
    expect(redenen).toHaveLength(8);
    const vanzelf = lijst(domein('aanbiedertoewijzing'), 'REDENEN_DIE_VANZELF_VERDWIJNEN').map(
      (r) => `toewijzing: ${r}`,
    );
    expect(vanzelf).toEqual([...TAKEN_DIE_VANZELF_VERDWIJNEN]);
    const zelf = redenen.filter((taak) => !vanzelf.includes(taak));
    expect(
      lijst(domein('taken'), 'AF_TE_SLUITEN_TAKEN').flatMap((taak) => (taak === 'toewijzing' ? zelf : [taak])),
    ).toEqual([...AF_TE_SLUITEN_TAKEN]);
    expect(lijst(domein('aanbiedertoewijzing'), 'TOEWIJZINGSSTANDEN')).toEqual([...TOEWIJZINGSSTANDEN]);
    const getal = (naam: string) => new RegExp(`export const ${naam} = ([\\d_]+);`).exec(domein('besluit'))?.[1];
    expect([getal('MOTIVERING_MAX'), getal('REDEN_MAX')].map((g) => Number(g?.replace('_', '')))).toEqual([
      MOTIVERING_MAX,
      REDEN_MAX,
    ]);
    expect(lijst(bericht, 'EENHEDEN')).toEqual([...EENHEDEN]);
    expect(lijst(bericht, 'FREQUENTIES')).toEqual([...FREQUENTIES]);
    expect(beoordeling).toContain(`export const MAX_ONDERDEEL = ${MAX_ONDERDEEL};`);
    expect(beoordeling).toContain(`export const MAX_VERANTWOORDELIJKE = ${MAX_VERANTWOORDELIJKE};`);
    for (const deel of BEOORDELINGSDELEN) expect(beoordeling).toContain(`['${deel}', `);
  });

  // Het schema is streng: een waarde die de API erbij krijgt en de werkplek niet kent, laat het hele scherm vallen (ADR-0028, #545).
  it('elke vaste waarde in het antwoord van de API kent de werkplek', () => {
    expect(lijst(domein('toewijzen'), 'JEUGDSTANDEN')).toEqual([...JEUGDSTANDEN]);
    expect(lijst(domein('besluit'), 'BESLUITSTANDEN')).toEqual([...BESLUITSTANDEN]);
    expect(lijst(domein('dossier'), 'DOSSIERPUNTEN')).toEqual([...DOSSIERPUNTEN]);
    expect(lijst(api('personen/domain/gezag'), 'GEZAGSANTWOORDEN')).toEqual([...GEZAGSANTWOORDEN]);
    expect(typewaarden(domein('andere-ouder'), 'RedenAndereOuder')).toEqual([...REDENEN_ANDERE_OUDER]);
    expect(typewaarden(domein('woonplaats'), 'RedenWoonplaats')).toEqual([...REDENEN_WOONPLAATS]);
    const opslag = api('jeugd/application/aanbiedertoewijzingsopslag');
    expect(typewaarden(opslag, 'Berichtaanleiding')).toEqual([...BERICHTAANLEIDINGEN]);
    // De eigen taken staan los in het type; `toewijzing` is daar de soort zonder reden. De rest komt uit AF_TE_SLUITEN_TAKEN hierboven.
    const eigen = typewaarden(domein('taken'), 'Jeugdtaak').filter((taak) => taak !== 'toewijzing');
    expect([...eigen, ...TAKEN_DIE_VANZELF_VERDWIJNEN, ...AF_TE_SLUITEN_TAKEN]).toEqual([...JEUGDTAKEN]);
  });

  it('elke vaste waarde bij een zaak na een verwijzing kent de werkplek (R-110 tot en met R-114)', () => {
    const [verzoek, toets, gezag] = [domein('verzoek'), domein('verwijzingstoets'), domein('gezagsdragers')];
    expect(lijst(api('jeugd/application/jeugdwerkopslag'), 'JEUGDWEGEN')).toEqual([...JEUGDWEGEN]);
    expect(lijst(verzoek, 'VERWIJZERTYPES')).toEqual([...VERWIJZERTYPES]);
    expect(lijst(verzoek, 'REDENEN_ZONDER_ZAAK')).toEqual([...REDENEN_ZONDER_ZAAK]);
    expect(typewaarden(verzoek, 'RedenBuitenDezeRonde')).toEqual([...REDENEN_BUITEN_DEZE_RONDE]);
    expect(lijst(toets, 'TOETSVRAGEN')).toEqual([...TOETSVRAGEN]);
    expect(typewaarden(toets, 'RedenVerwijzingstoets')).toEqual([...REDENEN_VERWIJZINGSTOETS]);
    expect(toets).toContain(`export const TOELICHTING_MAX = ${TOETSTOELICHTING_MAX};`);
    expect(lijst(gezag, 'GEZAGSVASTSTELLINGEN')).toEqual([...GEZAGSVASTSTELLINGEN]);
    expect(typewaarden(gezag, 'RedenGezag')).toEqual([...REDENEN_GEZAG]);
    expect(lijst(domein('verwijzing'), 'PRODUCTSTANDEN')).toEqual([...PRODUCTSTANDEN]);
  });

  it('elke invoerfout over de andere ouder, de blokkade en de woonplaats heeft een tekst bij een veld', () => {
    const fouten = [domein('andere-ouder'), domein('blokkade'), domein('woonplaats')].flatMap((bron) =>
      [...bron.matchAll(/(?:fout\(|fout: )'([^']+)'/g)].map((m) => m[1] ?? ''),
    );

    expect(fouten.length).toBeGreaterThan(5);
    for (const fout of fouten) expect(veldfoutBij(fout), fout).toBeDefined();
    for (const reden of ['iets nieuws', '', 'toString', 'constructor']) expect(veldfoutBij(reden)).toBeUndefined();
  });

  it('elke fout over de verzenddag heeft een tekst bij het veld', () => {
    const fouten = [
      ...(/export type Verzenddagfout =([^;]*);/.exec(api('kalender/domain/verzenddag'))?.[1] ?? '').matchAll(
        /'([^']+)'/g,
      ),
      ...domein('besluit').matchAll(/fout: Verzenddagfout \| '([^']+)'/g),
    ].map((m) => m[1] ?? '');

    expect(fouten).toHaveLength(4);
    for (const fout of fouten) expect(veldfoutBij(fout)?.veld, fout).toBe('dag');
  });

  it('wat er voor een bericht aan de aanbieder mist, heeft elk een eigen zin; de rest staat als veld in een rij', () => {
    const gebreken = lijst(domein('aanbiedertoewijzing'), 'BERICHTGEBREKEN');

    expect(gebreken).toHaveLength(10);
    expect(new Set(gebreken.map((g) => watOntbreekt([g]))).size).toBe(gebreken.length);
    for (const gebrek of gebreken) expect(watOntbreekt([gebrek]), gebrek).not.toMatch(/^Nog niet ingevuld/);
    expect(watOntbreekt(['omvang', 'ouder niet in de BRP', 'motivering'])).toBe(
      'Nog niet ingevuld: omvang, motivering. De BRP kent de ouder niet.',
    );
  });

  it('elke reden waarom een besluit niet kan worden vastgesteld, heeft een eigen zin', () => {
    const redenen = (bestand: string, type: string) => typewaarden(domein(bestand), type);
    const alle = [
      ...redenen('besluit', 'RedenBevoegdheid'),
      ...redenen('besluit', 'RedenNietVaststellen'),
      ...redenen('andere-ouder', 'RedenAndereOuder'),
      ...redenen('woonplaats', 'RedenWoonplaats'),
      ...redenen('gezagsdragers', 'RedenGezag').filter((reden) => reden !== 'gezagsbron niet bereikbaar'),
      ...redenen('verwijzingstoets', 'RedenVerwijzingstoets'),
    ];

    expect(alle.length).toBe(14);
    expect(new Set(alle.map(waaromNietVaststellen)).size).toBe(alle.length);
    for (const reden of alle) expect(waaromNietVaststellen(reden), reden).not.toBe(waaromNietVaststellen('x'));
  });

  it('intrekken: dezelfde manieren, elke invoerfout bij een veld, en elke reden over het gezag een eigen zin (R-049)', () => {
    const gedeeld = api('intrekking/domain/intrekking');
    expect(lijst(gedeeld, 'INTREKWEGEN')).toEqual([...INTREKWEGEN]);
    const fouten = typewaarden(gedeeld, 'Intrekfout');
    expect(fouten).toHaveLength(4);
    for (const fout of fouten) expect(intrekveldfout(fout, 'ouder'), fout).toBeDefined();

    const redenen = [
      ...typewaarden(domein('besluit'), 'RedenBevoegdheid'),
      ...typewaarden(domein('intrekking'), 'RedenNietIntrekken'),
    ];
    expect(redenen).toHaveLength(3);
    expect(new Set([...redenen, 'x'].map(waaromNietIntrekken)).size).toBe(redenen.length + 1);
  });
});
