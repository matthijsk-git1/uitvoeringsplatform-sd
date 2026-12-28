// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { foutBijAfwezigheid } from './afwezigheidfouten';

// Als tekst gelezen, niet geïmporteerd: de werkplek hangt niet aan de code van de API.
const domein = readFileSync(new URL('../../api/src/wmo-melding/domain/afwezigheid.ts', import.meta.url), 'utf8');

describe('de fouten van de API bij afwezigheid (AUD-069)', () => {
  it('elke reden die de API kent, heeft een veld en een tekst', () => {
    const type = /export type Afwezigheidfout =([^;]+);/.exec(domein)?.[1] ?? '';
    const redenen = [...type.matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '');
    expect(redenen).toHaveLength(6);
    for (const reden of redenen) expect(foutBijAfwezigheid(reden), reden).toBeDefined();
  });

  it('een onbekende reden of een naam van Object geeft niets', () => {
    for (const reden of ['iets nieuws', '', 'toString', '__proto__']) expect(foutBijAfwezigheid(reden)).toBeUndefined();
  });
});
