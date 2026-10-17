import { describe, expect, it } from 'vitest';
import { leesCookies, maakCookie, verwijderCookie } from './cookies.js';

describe('cookies', () => {
  it('leest cookies uit de header, ook met spaties en een = in de waarde', () => {
    expect(leesCookies('a=1; werkplek_sessie=abc=; b=2')).toEqual(
      new Map([
        ['a', '1'],
        ['werkplek_sessie', 'abc='],
        ['b', '2'],
      ]),
    );
  });

  it('een lege of ontbrekende header geeft geen cookies', () => {
    expect(leesCookies(undefined).size).toBe(0);
    expect(leesCookies('').size).toBe(0);
  });

  it('maakt een cookie met HttpOnly, SameSite, Path en Max-Age; Secure alleen als gevraagd', () => {
    expect(maakCookie('s', 'w', { sameSite: 'Strict', pad: '/', maxAgeSeconden: 60, secure: false })).toBe(
      's=w; Path=/; Max-Age=60; HttpOnly; SameSite=Strict',
    );
    expect(maakCookie('s', 'w', { sameSite: 'Lax', pad: '/auth/terug', maxAgeSeconden: 600, secure: true })).toBe(
      's=w; Path=/auth/terug; Max-Age=600; HttpOnly; SameSite=Lax; Secure',
    );
  });

  it('weigert een waarde met tekens die een cookie kunnen breken', () => {
    expect(() => maakCookie('s', 'a;b', { sameSite: 'Strict', pad: '/', maxAgeSeconden: 1, secure: false })).toThrow();
  });

  it('verwijdert een cookie met Max-Age=0 op hetzelfde pad', () => {
    expect(verwijderCookie('s', { sameSite: 'Strict', pad: '/', secure: false })).toBe(
      's=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict',
    );
  });
});
