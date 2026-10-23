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
    resume: () => undefined,
  });
  return { v, stuur: () => (v.emit('data', Buffer.from(lichaam)), v.emit('end')) };
}

function antwoord() {
  const a = {
    code: 0,
    lichaam: undefined as unknown,
    status(code: number) {
      a.code = code;
      return a;
    },
    json(lichaam: unknown) {
      a.lichaam = lichaam;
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

  it('boven de grens: de rest weglezen en dan 413, niet meteen (anders EPIPE bij de afzender); geen geldige JSON: 400', () => {
    const groot = verzoek('/meldingen/M-1/documenten', JSON.stringify({ x: 'y'.repeat(200) }));
    const a = antwoord();
    groteJsonOp(PAD, 100)(groot.v, a, () => {
      throw new Error('mag niet verder');
    });
    expect(a.code).toBe(0);
    groot.stuur();
    expect(a.code).toBe(413);

    const kapot = verzoek('/meldingen/M-1/documenten', '{kapot');
    const b = antwoord();
    groteJsonOp(PAD, 100)(kapot.v, b, () => undefined);
    kapot.stuur();
    expect(b.code).toBe(400);
  });

  it('een te grote content-length: niets bewaren, na het weglezen 413', () => {
    const { v, stuur } = verzoek('/meldingen/M-1/documenten', '{"a":1}', { 'content-length': '101' });
    const a = antwoord();
    groteJsonOp(PAD, 100)(v, a, () => {
      throw new Error('mag niet verder');
    });
    stuur();
    expect([a.code, v.body]).toEqual([413, undefined]);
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
