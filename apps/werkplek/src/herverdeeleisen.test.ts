// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HERVERDEELREDENEN } from './bff/herverdelen';
import { foutBijHerverdelen, MAX_TOELICHTING, WOORDEN_BIJ_REDEN } from './herverdeeleisen';

// De reden van een 422 is een vaste waarde (ADR-0028, aanvulling 2026-12-04); de werkplek leest de zin niet meer
// (#255). De lijst met herverdeelredenen en de grens van de toelichting staan wel nog dubbel: die legt deze test naast
// de domeinlaag van de API. Als tekst gelezen, niet geïmporteerd: de werkplek hangt niet aan de code van de API.
const domein = readFileSync(new URL('../../api/src/wmo-melding/domain/herverdelen.ts', import.meta.url), 'utf8');

describe('de eisen van de API bij herverdelen', () => {
  it('een bekende reden geeft het veld en de tekst', () => {
    expect(foutBijHerverdelen('reden ontbreekt')).toEqual({ veld: 'reden', tekst: 'Kies een reden.' });
    expect(foutBijHerverdelen('nieuwe consulent is dezelfde als de huidige')).toEqual({
      veld: 'naar',
      tekst: 'Deze consulent heeft de melding al. Kies een andere.',
    });
  });

  it('een reden van overdragen alleen, een onbekende of een naam van Object geeft niets', () => {
    for (const reden of ['vorige consulent ontbreekt', 'iets nieuws', '', 'toString', '__proto__']) {
      expect(foutBijHerverdelen(reden)).toBeUndefined();
    }
  });

  it('de redenen van het formulier zijn die van de API, in dezelfde volgorde, elk met woorden (#263)', () => {
    const lijst = HERVERDEELREDENEN.map((r) => `'${r}'`).join(', ');

    expect(domein).toContain(`export const HERVERDEELREDENEN = [${lijst}] as const;`);
    expect(Object.keys(WOORDEN_BIJ_REDEN)).toEqual([...HERVERDEELREDENEN]);
  });

  it('de grens van de toelichting die het scherm noemt, is die van de API', () => {
    expect(domein).toContain(`const MAX_TOELICHTING = ${MAX_TOELICHTING};`);
  });
});
