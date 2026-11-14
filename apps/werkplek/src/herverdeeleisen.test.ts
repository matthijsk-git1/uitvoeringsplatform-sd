// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HERVERDEELREDENEN } from './bff/herverdelen';
import { FOUT_BIJ_VELD, MAX_TOELICHTING } from './herverdeeleisen';

// Het formulier herkent een 422 aan de zin die de API in `message` zet (`Ongeldige invoer: <fout>`). Deze test leest
// elke `fout` uit `toetsReden` (domein) en elke `OngeldigeInvoer` uit de use case, en legt die naast de sleutels van
// `FOUT_BIJ_VELD`: een nieuwe of veranderde zin laat hem falen, in plaats van dat de fout stil van het veld naar een
// algemene melding gaat (review PR #248, punt 2). Ook de redenen en de grens van de toelichting zijn die van de API.
// Als tekst gelezen, niet geïmporteerd: de werkplek hangt niet aan de code van de API.
const api = (pad: string) => readFileSync(new URL(`../../api/src/wmo-melding/${pad}`, import.meta.url), 'utf8');
const domein = api('domain/herverdelen.ts');
const useCase = api('application/melding-herverdelen.ts');

describe('de eisen van de API bij herverdelen', () => {
  it('elke fout uit toetsReden en de use case heeft een tekst bij een veld, en andersom', () => {
    const uitHetDomein = [...domein.matchAll(/fout: '([^']+)'/g)].map((m) => m[1]);
    const uitDeUseCase = [...useCase.matchAll(/new OngeldigeInvoer\('([^']+)'\)/g)].map((m) => m[1]);

    expect(uitHetDomein.length).toBeGreaterThan(0);
    expect(uitDeUseCase.length).toBeGreaterThan(0);
    // De use case geeft de fout van toetsReden door; een andere vorm van doorgeven valt zo ook op.
    expect(useCase).toContain('new OngeldigeInvoer(reden.fout)');
    expect([...new Set([...uitHetDomein, ...uitDeUseCase])].sort()).toEqual(Object.keys(FOUT_BIJ_VELD).sort());
  });

  it('de redenen van het formulier zijn die van de API, in dezelfde volgorde', () => {
    const lijst = HERVERDEELREDENEN.map((r) => `'${r}'`).join(', ');

    expect(domein).toContain(`export const HERVERDEELREDENEN = [${lijst}] as const;`);
  });

  it('de grens van de toelichting die het scherm noemt, is die van de API', () => {
    expect(domein).toContain(`const MAX_TOELICHTING = ${MAX_TOELICHTING};`);
  });
});
