import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { groteJsonOp } from './grote-json.js';

// De grote body alleen op de route om een document toe te voegen (ADR-0030).
const PAD = /^\/meldingen\/[^/]+\/documenten\/?$/;

function verzoek(path: string, lichaam: string, headers: Record<string, string> = {}) {
  const v = Object.assign(new EventEmitter(), {
    method: 'POST',
    path,
    headers: { 'content-type': 'application/json', ...headers },
    body: undefined as unknown,
    pause: () => undefined,
  });
  return { v, stuur: () => (v.emit('data', Buffer.from(lichaam)), v.emit('end')) };
}

function antwoord() {
  const a = {
    code: 0,
    lichaam: undefined as unknown,
    headers: {} as Record<string, string>,
    status(code: number) {
      a.code = code;
      return a;
    },
    json(lichaam: unknown) {
      a.lichaam = lichaam;
    },
    setHeader(naam: string, waarde: string) {
      a.headers[naam] = waarde;
    },
  };
  return a;
}

describe('groteJsonOp', () => {
  it('op de route: leest de body en zet hem', () => {
    const { v, stuur } = verzoek('/meldingen/M-1/documenten', '{"soort":"offerte"}');
    let verder = false;
    groteJsonOp(PAD, 100)(v, antwoord(), () => (verder = true));
    stuur();
    expect(verder).toBe(true);
    expect(v.body).toEqual({ soort: 'offerte' });
  });

  it('boven de grens: 413 en de verbinding dicht; geen geldige JSON: 400', () => {
    const groot = verzoek('/meldingen/M-1/documenten', JSON.stringify({ x: 'y'.repeat(200) }));
    const a = antwoord();
    groteJsonOp(PAD, 100)(groot.v, a, () => {
      throw new Error('mag niet verder');
    });
    groot.stuur();
    expect([a.code, a.headers['Connection']]).toEqual([413, 'close']);

    const kapot = verzoek('/meldingen/M-1/documenten', '{kapot');
    const b = antwoord();
    groteJsonOp(PAD, 100)(kapot.v, b, () => undefined);
    kapot.stuur();
    expect(b.code).toBe(400);
  });

  it('een te grote content-length: meteen 413, zonder te lezen', () => {
    const { v } = verzoek('/meldingen/M-1/documenten', '', { 'content-length': '101' });
    const a = antwoord();
    groteJsonOp(PAD, 100)(v, a, () => undefined);
    expect(a.code).toBe(413);
  });

  it('andere routes, methoden of types: niets gedaan, de standaard parser (100 kB) neemt het over', () => {
    for (const [pad, methode, type] of [
      ['/meldingen/M-1/verslag', 'POST', 'application/json'],
      ['/meldingen/M-1/documenten', 'GET', 'application/json'],
      ['/meldingen/M-1/documenten', 'POST', 'text/plain'],
      ['/meldingen/M-1/documenten/DOC-1', 'POST', 'application/json'],
    ] as const) {
      const { v } = verzoek(pad, '{}', { 'content-type': type });
      Object.assign(v, { method: methode });
      let verder = false;
      groteJsonOp(PAD, 100)(v, antwoord(), () => (verder = true));
      expect([pad, methode, type, verder, v.body]).toEqual([pad, methode, type, true, undefined]);
    }
  });
});
