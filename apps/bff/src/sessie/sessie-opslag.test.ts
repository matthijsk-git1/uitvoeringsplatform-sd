import { describe, expect, it } from 'vitest';
import { InMemorySessieOpslag, type Sessie } from './sessie-opslag.js';

const MINUUT = 60_000;

function opzet() {
  let nu = 1_000_000;
  const opslag = new InMemorySessieOpslag(() => nu, {
    inactiefMs: 30 * MINUUT,
    maximaalMs: 8 * 60 * MINUUT,
    inlogMs: 10 * MINUUT,
  });
  return { opslag, verstrijk: (ms: number) => void (nu += ms) };
}

const sessie: Sessie = {
  gemeente: 'vlietdorp',
  accessToken: 'a',
  accessVerlooptOp: 2_000_000,
  refreshToken: 'r',
  idToken: 'i',
};

describe('sessieopslag in het geheugen (ADR-0018)', () => {
  it('maakt een sessie met een onvoorspelbaar ID van 256 bits', () => {
    const { opslag } = opzet();
    const id = opslag.maak(sessie);

    expect(Buffer.from(id, 'base64url')).toHaveLength(32);
    expect(opslag.maak(sessie)).not.toBe(id);
    expect(opslag.haal(id)).toEqual(sessie);
  });

  it('een sessie verloopt na 30 minuten zonder gebruik', () => {
    const { opslag, verstrijk } = opzet();
    const id = opslag.maak(sessie);

    verstrijk(29 * MINUUT);
    expect(opslag.haal(id)).toBeDefined();
    verstrijk(29 * MINUUT);
    expect(opslag.haal(id)).toBeDefined();
    verstrijk(31 * MINUUT);
    expect(opslag.haal(id)).toBeUndefined();
  });

  it('een sessie verloopt na 8 uur, ook bij gebruik', () => {
    const { opslag, verstrijk } = opzet();
    const id = opslag.maak(sessie);

    for (let i = 0; i < 16; i++) {
      verstrijk(29 * MINUUT);
      opslag.haal(id);
    }
    verstrijk(29 * MINUUT);
    expect(opslag.haal(id)).toBeUndefined();
  });

  it('werkt een sessie bij en verwijdert hem', () => {
    const { opslag } = opzet();
    const id = opslag.maak(sessie);

    opslag.werkBij(id, { ...sessie, accessToken: 'b' });
    expect(opslag.haal(id)?.accessToken).toBe('b');
    opslag.verwijder(id);
    expect(opslag.haal(id)).toBeUndefined();
  });

  it('een inlogpoging is maar één keer te gebruiken', () => {
    const { opslag } = opzet();
    const id = opslag.bewaarInlog({ gemeente: 'vlietdorp', state: 's', nonce: 'n', codeVerifier: 'v' });

    expect(opslag.neemInlog(id)).toEqual({ gemeente: 'vlietdorp', state: 's', nonce: 'n', codeVerifier: 'v' });
    expect(opslag.neemInlog(id)).toBeUndefined();
  });

  it('een inlogpoging verloopt na 10 minuten', () => {
    const { opslag, verstrijk } = opzet();
    const id = opslag.bewaarInlog({ gemeente: 'vlietdorp', state: 's', nonce: 'n', codeVerifier: 'v' });

    verstrijk(11 * MINUUT);
    expect(opslag.neemInlog(id)).toBeUndefined();
  });

  it('een sessie-ID is geen inlog-ID en andersom', () => {
    const { opslag } = opzet();
    const inlog = opslag.bewaarInlog({ gemeente: 'vlietdorp', state: 's', nonce: 'n', codeVerifier: 'v' });
    const id = opslag.maak(sessie);

    expect(opslag.haal(inlog)).toBeUndefined();
    expect(opslag.neemInlog(id)).toBeUndefined();
  });
});
