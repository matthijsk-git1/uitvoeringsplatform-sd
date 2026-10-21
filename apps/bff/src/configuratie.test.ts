import { describe, expect, it } from 'vitest';
import { leesConfiguratie } from './configuratie.js';

const geldig = {
  GEMEENTEN: 'vlietdorp,heuvelstad',
  KEYCLOAK_URL: 'http://127.0.0.1:8080/',
  API_URL: 'http://127.0.0.1:3000',
  WERKPLEK_URL: 'http://localhost:5173',
  WERKPLEK_CLIENT_SECRET_VLIETDORP: 'geheim-v',
  WERKPLEK_CLIENT_SECRET_HEUVELSTAD: 'geheim-h',
};

describe('configuratie van de BFF (ADR-0018)', () => {
  it('leest per gemeente de issuer en het client-secret', () => {
    const configuratie = leesConfiguratie(geldig);

    expect(configuratie.gemeenten).toEqual([
      { gemeente: 'vlietdorp', issuer: 'http://127.0.0.1:8080/realms/vlietdorp', clientSecret: 'geheim-v' },
      { gemeente: 'heuvelstad', issuer: 'http://127.0.0.1:8080/realms/heuvelstad', clientSecret: 'geheim-h' },
    ]);
    expect(configuratie.app).toBe('werkplek');
    expect(configuratie.clientId).toBe('werkplek');
    expect(configuratie.apiUrl).toBe('http://127.0.0.1:3000');
    expect(configuratie.appUrl).toBe('http://localhost:5173');
    expect(configuratie.cookies).toEqual({ sessie: 'werkplek_sessie', inlog: 'werkplek_inlog' });
  });

  it('de redirect-URI ligt op de origin van de werkplek', () => {
    expect(leesConfiguratie(geldig).redirectUri).toBe('http://localhost:5173/auth/terug');
  });

  it('weigert een ontbrekend client-secret en noemt alleen de variabele, niet de waarden', () => {
    const zonder = { ...geldig, WERKPLEK_CLIENT_SECRET_HEUVELSTAD: undefined };

    expect(() => leesConfiguratie(zonder)).toThrow('WERKPLEK_CLIENT_SECRET_HEUVELSTAD');
    expect(() => leesConfiguratie(zonder)).not.toThrow('geheim-v');
  });

  it('weigert een ongeldige gemeentenaam', () => {
    expect(() => leesConfiguratie({ ...geldig, GEMEENTEN: 'vlietdorp,../x' })).toThrow('GEMEENTEN');
  });

  it('weigert een URL die geen http of https is', () => {
    expect(() => leesConfiguratie({ ...geldig, API_URL: 'file:///etc/passwd' })).toThrow('API_URL');
  });

  it('vertrouwt standaard geen proxy', () => {
    expect(leesConfiguratie(geldig).vertrouwdeProxyHops).toBe(0);
  });

  it("leest het aantal vertrouwde proxy's", () => {
    expect(leesConfiguratie({ ...geldig, VERTROUWDE_PROXY_HOPS: '1' }).vertrouwdeProxyHops).toBe(1);
  });

  it.each(['', 'ja', '-1', '1.5', '10', 'loopback'])('weigert VERTROUWDE_PROXY_HOPS=%j', (waarde) => {
    expect(() => leesConfiguratie({ ...geldig, VERTROUWDE_PROXY_HOPS: waarde })).toThrow('VERTROUWDE_PROXY_HOPS');
  });

  it('weigert een werkplek-URL met een pad', () => {
    expect(() => leesConfiguratie({ ...geldig, WERKPLEK_URL: 'http://localhost:5173/werkplek' })).toThrow(
      'WERKPLEK_URL',
    );
  });

  it('BFF_APP=portaal: client portaal, PORTAAL_URL, eigen secrets en eigen cookienamen (ADR-0026)', () => {
    const configuratie = leesConfiguratie({
      ...geldig,
      BFF_APP: 'portaal',
      PORTAAL_URL: 'http://localhost:5174/',
      PORTAAL_CLIENT_SECRET_VLIETDORP: 'geheim-pv',
      PORTAAL_CLIENT_SECRET_HEUVELSTAD: 'geheim-ph',
    });

    expect(configuratie.app).toBe('portaal');
    expect(configuratie.clientId).toBe('portaal');
    expect(configuratie.appUrl).toBe('http://localhost:5174');
    expect(configuratie.redirectUri).toBe('http://localhost:5174/auth/terug');
    expect(configuratie.gemeenten.map((g) => g.clientSecret)).toEqual(['geheim-pv', 'geheim-ph']);
    expect(configuratie.cookies).toEqual({ sessie: 'portaal_sessie', inlog: 'portaal_inlog' });
  });

  it('BFF_APP=portaal gebruikt nooit de secrets of de URL van de werkplek', () => {
    expect(() => leesConfiguratie({ ...geldig, BFF_APP: 'portaal' })).toThrow('PORTAAL_URL');
    expect(() => leesConfiguratie({ ...geldig, BFF_APP: 'portaal', PORTAAL_URL: 'http://localhost:5174' })).toThrow(
      'PORTAAL_CLIENT_SECRET_VLIETDORP',
    );
  });

  it('weigert een onbekende app', () => {
    expect(() => leesConfiguratie({ ...geldig, BFF_APP: 'beheer' })).toThrow('BFF_APP');
  });
});
