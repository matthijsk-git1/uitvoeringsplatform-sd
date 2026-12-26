import { describe, expect, it } from 'vitest';
import { inloggenBij, leesZaakdoel, ZAAKSCHERMEN } from './zaakdoel';

// Terug naar dezelfde zaak na het inloggen (ADR-0018, aanvulling 2026-12-25; AUD-064).
describe('leesZaakdoel', () => {
  it.each(Object.entries(ZAAKSCHERMEN))('%s: de naam van het scherm en het nummer', (scherm, patroon) => {
    expect(leesZaakdoel(patroon.replace(':nummer', 'M-1'))).toEqual({ scherm, zaak: 'M-1' });
  });

  it.each([
    '/',
    '/taken',
    '/team',
    '/besluiten',
    '/jeugd/besluiten',
    '/beheer',
    '/beheer/teams/T-1',
    '/meldingen',
    '/meldingen/M-1/onbekend',
  ])('%s is geen scherm over één zaak', (pad) => {
    expect(leesZaakdoel(pad)).toBeUndefined();
  });

  it.each(['/meldingen/M%2F1', '/meldingen/M.1/verslag', `/meldingen/${'M'.repeat(101)}`, '/meldingen/%E0'])(
    '%s: een nummer dat de BFF niet aanneemt, geeft geen doel',
    (pad) => {
      expect(leesZaakdoel(pad)).toBeUndefined();
    },
  );

  // De pagina van een team gaat over geen zaak: de beheerder begint na het inloggen op de lijst met teams (AUD-075).
  it('elk scherm van de werkplek met een nummer in het pad staat in de tabel, behalve die van het beheer', () => {
    const app =
      import.meta.glob<string>('./App.tsx', { query: '?raw', import: 'default', eager: true })['./App.tsx'] ?? '';
    const paden = new Set(
      [...app.matchAll(/'(\/[a-z/]+\/:[a-z]+[a-z/]*)'/g)].map((m) => m[1]?.replace(/:[a-z]+/, ':nummer')),
    );
    expect([...paden].filter((pad) => !pad?.startsWith('/beheer/')).sort()).toEqual(Object.values(ZAAKSCHERMEN).sort());
  });
});

describe('inloggenBij', () => {
  it('geeft de naam van het scherm en het nummer mee, nooit een adres', () => {
    expect(inloggenBij('vlietdorp', { scherm: 'verslag', zaak: 'M-1' })).toBe(
      '/auth/inloggen/vlietdorp?scherm=verslag&zaak=M-1',
    );
    expect(inloggenBij('vlietdorp')).toBe('/auth/inloggen/vlietdorp');
  });
});
