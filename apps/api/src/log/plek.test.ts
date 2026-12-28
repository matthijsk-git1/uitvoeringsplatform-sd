import { createConnection } from 'node:net';
import { describe, expect, it } from 'vitest';
import { plekVan } from './plek.js';

// De plek van een fout in de code (AUD-009; ADR-0003, aanvulling 2026-12-25): alleen bestanden en regelnummers, nooit iets uit de melding. Die
// kan een adres of een BSN bevatten (security.md). Synthetisch adres.
const ADRES = 'test-inwoner@voorbeeld.example';

describe('de plek van een fout', () => {
  it('de eigen code, met het pad vanaf de wortel van de app', () => {
    const plek = plekVan(new TypeError(`ongeldig adres ${ADRES}`));
    expect(plek[0]).toMatch(/^log\/plek\.test\.ts:\d+$/);
    expect(plek.every((p) => /^[\w./@+-]+:\d+$/.test(p))).toBe(true);
  });

  it('elke plek één keer, en hoogstens vijf: Kysely zet de stack van de aanroep onder die van de fout', () => {
    const fout = new Error('x');
    const regels = [1, 2, 1, 3, 4, 5, 6].map((nummer) => `    at iets (${import.meta.dirname}/plek.ts:${nummer}:9)`);
    fout.stack = ['Error: x', ...regels].join('\n');
    expect(plekVan(fout)).toEqual([1, 2, 3, 4, 5].map((nummer) => `log/plek.ts:${nummer}`));
  });

  it('een melding over meer regels, ook een die op een plek lijkt, komt er niet in', () => {
    const nep = `${import.meta.dirname}/${ADRES}`;
    const plek = plekVan(
      new Error(`eerste regel\n    at ${ADRES}\n    at iets (${nep}:1:1)\n    at ${import.meta.dirname}/nep.ts:7:7`),
    );
    expect(plek.join(' ')).not.toMatch(/voorbeeld|nep/);
    expect(plek[0]).toMatch(/^log\/plek\.test\.ts:\d+$/);
  });

  it('is de melding achteraf veranderd, dan is ze niet meer uit de stack te halen: geen plek', () => {
    const fout = new Error(`oud ${ADRES}`);
    void fout.stack; // V8 legt de stack hier vast, met de oude melding.
    fout.message = 'nieuw';
    expect(plekVan(fout)).toEqual([]);
  });

  it('kwam de eigen code er niet aan te pas, dan de plek in het pakket', () => {
    const fout = new Error('Connection terminated');
    fout.stack = [
      'Error: Connection terminated',
      '    at Connection.<anonymous> (/app/node_modules/.pnpm/pg@8.16.3/node_modules/pg/lib/client.js:132:73)',
      '    at Object.onceWrapper (node:events:622:28)',
    ].join('\n');
    expect(plekVan(fout)).toEqual(['pg/lib/client.js:132']);
  });

  it('een fout van Node zelf, zonder eigen code of pakket: geen plek', async () => {
    const fout = await new Promise<Error>((klaar) => createConnection(1, '127.0.0.1').on('error', klaar));
    expect(plekVan(fout)).toEqual([]);
  });

  it('geen Error, of een Error zonder stack: geen plek', () => {
    const zonder = new Error('x');
    delete zonder.stack;
    expect([plekVan(`weg: ${ADRES}`), plekVan(null), plekVan(zonder)]).toEqual([[], [], []]);
  });
});
