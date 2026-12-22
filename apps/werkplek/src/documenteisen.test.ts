// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { eisBijReden } from './documenteisen';

// De reden van een 422 is een vaste waarde (ADR-0028, aanvulling 2026-12-04); de werkplek leest de zin niet meer
// (#255). De grenzen die het scherm noemt, staan wel nog dubbel: die legt deze test naast de domeinlaag van de API.
// Als tekst gelezen, niet geïmporteerd: de werkplek hangt niet aan de code van de API.
const lees = (pad: string) => readFileSync(new URL(`../../api/src/${pad}`, import.meta.url), 'utf8');
const domein = lees('wmo-melding/domain/document.ts');
const inhoud = lees('documentinhoud/domain/inhoud.ts');

describe('de eisen van de API bij een document', () => {
  it('een bekende reden geeft een tekst bij het veld', () => {
    expect(eisBijReden('alleen PDF, JPEG of PNG')).toEqual({
      bestand: 'De inhoud van dit bestand is geen PDF, JPEG of PNG.',
    });
    expect(eisBijReden('onbekende herkomst')).toEqual({ herkomst: 'Kies een herkomst uit de lijst.' });
  });

  it('een onbekende reden, een lege reden of een naam van Object geeft niets: dan een algemene melding', () => {
    for (const reden of ['iets nieuws', '', 'toString', '__proto__', 'constructor']) {
      expect(eisBijReden(reden)).toBeUndefined();
    }
  });

  it('de grenzen in de werkplek zijn die van de API', async () => {
    const { MAX_OMSCHRIJVING } = await import('./bff/documenten');
    const { MAX_DOCUMENT_BYTES } = await import('./bff/documentinhoud');

    expect(inhoud).toContain('export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;');
    expect(MAX_DOCUMENT_BYTES).toBe(5 * 1024 * 1024);
    expect(domein).toContain(`export const MAX_ONDERWERP = ${MAX_OMSCHRIJVING};`);
  });
});
