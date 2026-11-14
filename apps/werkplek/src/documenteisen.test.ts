// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EIS_VAN_DE_API } from './documenteisen';

// Het scherm herkent een 422 aan de zin die de API in `message` zet (`Ongeldige invoer: <fout>`). Deze test leest
// elke `fout` uit de domeinlaag van de API en legt die naast de sleutels van `EIS_VAN_DE_API`: een nieuwe of
// veranderde zin laat hem falen, in plaats van dat het veld stil een algemene melding wordt (review PR #241, K1).
// Als tekst gelezen, niet geïmporteerd: de werkplek hangt niet aan de code van de API.
const domein = readFileSync(new URL('../../api/src/wmo-melding/domain/document.ts', import.meta.url), 'utf8');

describe('de eisen van de API bij een document', () => {
  it('elke fout uit toetsDocument en toetsInhoud heeft een tekst bij een veld, en andersom', () => {
    const fouten = [...domein.matchAll(/fout: '([^']+)'/g)].map((m) => m[1]);

    expect(fouten.length).toBeGreaterThan(0);
    expect([...new Set(fouten)].sort()).toEqual(Object.keys(EIS_VAN_DE_API).sort());
  });

  it('de grenzen in de werkplek zijn die van de API', async () => {
    const { MAX_DOCUMENT_BYTES, MAX_OMSCHRIJVING } = await import('./bff/documenten');

    expect(domein).toContain('export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;');
    expect(MAX_DOCUMENT_BYTES).toBe(5 * 1024 * 1024);
    expect(domein).toContain(`export const MAX_ONDERWERP = ${MAX_OMSCHRIJVING};`);
  });
});
