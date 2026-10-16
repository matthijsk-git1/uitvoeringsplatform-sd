import { describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from './configuratie.js';

const geldig = {
  DB_HOST: '127.0.0.1',
  DB_PORT: '5432',
  GEMEENTEN: 'vlietdorp, heuvelstad',
  APP_VLIETDORP_PASSWORD: 'geheim-v',
  APP_HEUVELSTAD_PASSWORD: 'geheim-h',
};

describe('leesConfiguratie', () => {
  it('maakt per gemeente een eigen database en rol', () => {
    const configuratie = leesConfiguratie(geldig);

    expect(configuratie.host).toBe('127.0.0.1');
    expect(configuratie.poort).toBe(5432);
    expect(configuratie.gemeenten).toEqual([
      { gemeente: 'vlietdorp', database: 'gemeente_vlietdorp', gebruiker: 'app_vlietdorp', wachtwoord: 'geheim-v' },
      { gemeente: 'heuvelstad', database: 'gemeente_heuvelstad', gebruiker: 'app_heuvelstad', wachtwoord: 'geheim-h' },
    ]);
  });

  it('weigert een ontbrekend wachtwoord en noemt de variabele, niet de waarde', () => {
    const zonder = { ...geldig, APP_HEUVELSTAD_PASSWORD: undefined };

    expect(() => leesConfiguratie(zonder)).toThrow(/APP_HEUVELSTAD_PASSWORD/);
  });

  it('weigert een lege lijst gemeenten', () => {
    expect(() => leesConfiguratie({ ...geldig, GEMEENTEN: ' ' })).toThrow(/GEMEENTEN/);
  });

  it('weigert een gemeentenaam die geen veilige databasenaam is', () => {
    expect(() => leesConfiguratie({ ...geldig, GEMEENTEN: 'vlietdorp,heuvel-stad' })).toThrow(/GEMEENTEN/);
  });

  it('weigert een dubbele gemeente', () => {
    expect(() => leesConfiguratie({ ...geldig, GEMEENTEN: 'vlietdorp,vlietdorp' })).toThrow(/GEMEENTEN/);
  });

  it('weigert een ongeldige poort', () => {
    expect(() => leesConfiguratie({ ...geldig, DB_PORT: 'abc' })).toThrow(/DB_PORT/);
  });
});

describe('leesBeheerConfiguratie', () => {
  it('leest de beheerrol voor migraties', () => {
    expect(leesBeheerConfiguratie({ POSTGRES_ADMIN_USER: 'beheerder', POSTGRES_ADMIN_PASSWORD: 'x' })).toEqual({
      gebruiker: 'beheerder',
      wachtwoord: 'x',
    });
  });

  it('weigert ontbrekende beheergegevens', () => {
    expect(() => leesBeheerConfiguratie({ POSTGRES_ADMIN_USER: 'beheerder' })).toThrow(/POSTGRES_ADMIN_PASSWORD/);
  });
});
