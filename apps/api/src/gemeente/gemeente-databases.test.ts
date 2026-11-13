import type { Kysely } from 'kysely';
import { describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { Log } from '../log/log.js';
import { leesConfiguratie } from './configuratie.js';
import { parseGemeente } from './gemeente.js';
import { GemeenteDatabases, maakPool, type Verbinding } from './gemeente-databases.js';

const configuratie = leesConfiguratie({
  DB_HOST: 'db.lokaal',
  DB_PORT: '6543',
  GEMEENTEN: 'vlietdorp,heuvelstad',
  APP_VLIETDORP_PASSWORD: 'geheim-v',
  APP_HEUVELSTAD_PASSWORD: 'geheim-h',
});

function nepDatabases() {
  const verbindingen: Verbinding[] = [];
  const gesloten: string[] = [];
  const databases = new GemeenteDatabases(configuratie, (verbinding) => {
    verbindingen.push(verbinding);
    return { verbinding, destroy: async () => void gesloten.push(verbinding.database) } as unknown as Kysely<Schema>;
  });
  return { databases, verbindingen, gesloten };
}

describe('GemeenteDatabases', () => {
  it('verbindt elke gemeente met de eigen database en de eigen rol', () => {
    const { databases } = nepDatabases();
    const vlietdorp = databases.voor(parseGemeente('vlietdorp', ['vlietdorp'])) as unknown as {
      verbinding: Verbinding;
    };
    const heuvelstad = databases.voor(parseGemeente('heuvelstad', ['heuvelstad'])) as unknown as {
      verbinding: Verbinding;
    };

    expect(vlietdorp.verbinding).toEqual({
      host: 'db.lokaal',
      poort: 6543,
      database: 'gemeente_vlietdorp',
      gebruiker: 'app_vlietdorp',
      wachtwoord: 'geheim-v',
    });
    expect(heuvelstad.verbinding).toEqual({
      host: 'db.lokaal',
      poort: 6543,
      database: 'gemeente_heuvelstad',
      gebruiker: 'app_heuvelstad',
      wachtwoord: 'geheim-h',
    });
  });

  it('geeft voor dezelfde gemeente steeds dezelfde verbinding', () => {
    const { databases } = nepDatabases();
    const gemeente = parseGemeente('vlietdorp', ['vlietdorp']);

    expect(databases.voor(gemeente)).toBe(databases.voor(gemeente));
  });

  it('weigert een gemeente zonder configuratie, zonder terug te vallen op een andere', () => {
    const { databases } = nepDatabases();

    expect(() => databases.voor(parseGemeente('elders', ['elders']))).toThrow(/Geen database voor gemeente elders/);
  });

  it('sluit alle verbindingen bij afsluiten', async () => {
    const { databases, gesloten } = nepDatabases();

    await databases.onModuleDestroy();

    expect(gesloten.sort()).toEqual(['gemeente_heuvelstad', 'gemeente_vlietdorp']);
  });
});

describe('maakPool (LES-0012)', () => {
  const verbinding: Verbinding = {
    host: 'db.lokaal',
    poort: 6543,
    database: 'gemeente_vlietdorp',
    gebruiker: 'app_vlietdorp',
    wachtwoord: 'geheim-v',
  };

  it('een verbroken verbinding in de pool stopt het proces niet: de pool heeft een luisteraar voor error', async () => {
    const regels: string[] = [];
    const logboek = new Log({ info: () => undefined, waarschuwing: () => undefined, fout: (r) => regels.push(r) });
    const pool = maakPool(verbinding, parseGemeente('vlietdorp', ['vlietdorp']), logboek);

    // Zonder luisteraar gooit emit('error') de fout; met luisteraar niet.
    expect(() =>
      pool.emit('error', Object.assign(new Error('Connection terminated unexpectedly'), { code: 'ECONNRESET' })),
    ).not.toThrow();
    // De gemeente vooraan (ADR-0003); van de fout alleen de naam en de code, niet de melding.
    expect(regels).toEqual(['vlietdorp: verbinding met gemeente_vlietdorp in de pool verbroken: Error (ECONNRESET)']);
    expect(regels.join()).not.toContain('geheim-v');
    await pool.end();
  });
});
