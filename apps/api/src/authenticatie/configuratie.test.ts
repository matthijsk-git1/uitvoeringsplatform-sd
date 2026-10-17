import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../gemeente/gemeente.js';
import { leesAuthenticatieConfiguratie } from './configuratie.js';

const gemeenten = ['vlietdorp', 'heuvelstad'].map((g) => parseGemeente(g, ['vlietdorp', 'heuvelstad']));

describe('leesAuthenticatieConfiguratie', () => {
  it('maakt per gemeente een issuer, zonder dubbele slash', () => {
    const configuratie = leesAuthenticatieConfiguratie(
      { KEYCLOAK_URL: 'http://127.0.0.1:8080/', API_AUDIENCE: 'uitvoeringsplatform-api' },
      gemeenten,
    );

    expect(configuratie.audience).toBe('uitvoeringsplatform-api');
    expect([...configuratie.issuers.entries()]).toEqual([
      ['http://127.0.0.1:8080/realms/vlietdorp', 'vlietdorp'],
      ['http://127.0.0.1:8080/realms/heuvelstad', 'heuvelstad'],
    ]);
  });

  it('weigert ontbrekende of ongeldige configuratie en noemt de variabele', () => {
    expect(() => leesAuthenticatieConfiguratie({ API_AUDIENCE: 'x' }, gemeenten)).toThrow(/KEYCLOAK_URL/);
    expect(() => leesAuthenticatieConfiguratie({ KEYCLOAK_URL: 'geen url', API_AUDIENCE: 'x' }, gemeenten)).toThrow(
      /KEYCLOAK_URL/,
    );
    expect(() => leesAuthenticatieConfiguratie({ KEYCLOAK_URL: 'http://kc' }, gemeenten)).toThrow(/API_AUDIENCE/);
  });
});
