import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { type Kysely, sql } from 'kysely';
import { describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { alsTekst, Log } from '../log/log.js';
import { metVerzoeknummer } from '../log/verzoeknummer.js';
import { leesConfiguratie, leesLockTimeout, leesStatementTimeout } from './configuratie.js';
import { parseGemeente } from './gemeente.js';
import {
  DatabaseOnbereikbaar,
  databasesVanDeApi,
  GemeenteDatabases,
  maakPool,
  maakPostgresDatabase,
  type Verbinding,
} from './gemeente-databases.js';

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

  it('gemeenten: alleen de namen, op volgorde van de configuratie', () => {
    expect(nepDatabases().databases.gemeenten).toEqual(['vlietdorp', 'heuvelstad']);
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
    const logboek = new Log(
      { info: () => undefined, waarschuwing: () => undefined, fout: (r) => regels.push(r) },
      alsTekst,
    );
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

  it('een verbroken verbinding noemt niet het verzoek dat haar toevallig opende (AUD-009)', async () => {
    const regels: string[] = [];
    const logboek = new Log({ info: () => undefined, waarschuwing: () => undefined, fout: (r) => regels.push(r) });
    const pool = maakPool(verbinding, parseGemeente('vlietdorp', ['vlietdorp']), logboek);

    metVerzoeknummer('7K2M-Q9XD-4TWH', () => {
      logboek.fout('-', 'binnen het verzoek');
      pool.emit('error', new Error('Connection terminated unexpectedly'));
    });
    expect(regels.map((regel) => 'verzoek' in (JSON.parse(regel) as object))).toEqual([true, false]);
    await pool.end();
  });
});

describe('maakPool: een verbinding die in gebruik is (LES-0012)', () => {
  it('valt een verbinding weg terwijl ze in gebruik is, dan stopt het proces niet: elke verbinding heeft een luisteraar', async () => {
    const regels: string[] = [];
    const logboek = new Log(
      { info: () => undefined, waarschuwing: () => undefined, fout: (r) => regels.push(r) },
      alsTekst,
    );
    const pool = maakPool(
      {
        host: 'db.lokaal',
        poort: 6543,
        database: 'gemeente_vlietdorp',
        gebruiker: 'app_vlietdorp',
        wachtwoord: 'geheim-v',
      },
      parseGemeente('vlietdorp', ['vlietdorp']),
      logboek,
    );
    // Een uitgeleende verbinding: de pool heeft zijn eigen luisteraar er dan af gehaald (pg-pool).
    const client = new pg.Client();
    pool.emit('connect', client);

    expect(() =>
      client.emit('error', Object.assign(new Error('Connection terminated unexpectedly'), { code: 'ECONNRESET' })),
    ).not.toThrow();
    expect(regels).toEqual([
      'vlietdorp: verbinding met gemeente_vlietdorp verbroken terwijl ze in gebruik was: Error (ECONNRESET)',
    ]);
    await pool.end();
  });
});

describe('maakPool: lock_timeout (ADR-0033, aanvulling 2026-11-14)', () => {
  const verbinding: Verbinding = {
    host: 'db.lokaal',
    poort: 6543,
    database: 'gemeente_vlietdorp',
    gebruiker: 'app_vlietdorp',
    wachtwoord: 'geheim-v',
  };
  const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);

  it('zonder variabele: elke verbinding krijgt lock_timeout=5000 als startoptie', async () => {
    const pool = maakPool(verbinding, vlietdorp, undefined, leesLockTimeout({}));
    expect(pool.options.options).toBe('-c lock_timeout=5000');
    await pool.end();
  });

  it('DB_LOCK_TIMEOUT_MS overschrijft de standaard', async () => {
    const pool = maakPool(verbinding, vlietdorp, undefined, leesLockTimeout({ DB_LOCK_TIMEOUT_MS: '200' }));
    expect(pool.options.options).toBe('-c lock_timeout=200');
    await pool.end();
  });

  it('zonder vierde argument leest maakPool de variabele uit de omgeving', async () => {
    const vorige = process.env['DB_LOCK_TIMEOUT_MS'];
    process.env['DB_LOCK_TIMEOUT_MS'] = '750';
    try {
      const pool = maakPool(verbinding, vlietdorp);
      expect(pool.options.options).toBe('-c lock_timeout=750');
      await pool.end();
    } finally {
      if (vorige === undefined) delete process.env['DB_LOCK_TIMEOUT_MS'];
      else process.env['DB_LOCK_TIMEOUT_MS'] = vorige;
    }
  });

  it.each(['0', '-1', '1.5', 'abc', '', ' 200', '200ms', '99999999999'])(
    'weigert DB_LOCK_TIMEOUT_MS=%j, met alleen de naam van de variabele in de melding',
    (waarde) => {
      expect(() => leesLockTimeout({ DB_LOCK_TIMEOUT_MS: waarde })).toThrow(
        /^Ongeldige of ontbrekende configuratie: DB_LOCK_TIMEOUT_MS$/,
      );
    },
  );

  it.each([0, -5, 1.5, Number.NaN])('maakPool weigert een lock_timeout van %s', (waarde) => {
    expect(() => maakPool(verbinding, vlietdorp, undefined, waarde)).toThrow(/lock_timeout/);
  });
});

describe('maakPool: statement_timeout (ADR-0033, aanvulling 2026-12-25; AUD-049)', () => {
  const verbinding: Verbinding = {
    host: 'db.lokaal',
    poort: 6543,
    database: 'gemeente_vlietdorp',
    gebruiker: 'app_vlietdorp',
    wachtwoord: 'geheim-v',
  };
  const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);

  it('zonder grens: een migratie, een herstel of het vernietigen stopt niet na dertig seconden', async () => {
    const pool = maakPool(verbinding, vlietdorp, undefined, 5000);
    expect(pool.options.options).toBe('-c lock_timeout=5000');
    await pool.end();
  });

  it('met een grens: naast lock_timeout ook statement_timeout als startoptie', async () => {
    const pool = maakPool(verbinding, vlietdorp, undefined, 5000, 30_000);
    expect(pool.options.options).toBe('-c lock_timeout=5000 -c statement_timeout=30000');
    await pool.end();
  });

  it('dertig seconden, tenzij DB_STATEMENT_TIMEOUT_MS iets anders zegt', () => {
    expect(leesStatementTimeout({})).toBe(30_000);
    expect(leesStatementTimeout({ DB_STATEMENT_TIMEOUT_MS: '200' })).toBe(200);
  });

  // 0 zet de grens in postgres uit. Dat mag niet per ongeluk.
  it.each(['0', '-1', '1.5', '', '30s'])('weigert DB_STATEMENT_TIMEOUT_MS=%j', (waarde) => {
    expect(() => leesStatementTimeout({ DB_STATEMENT_TIMEOUT_MS: waarde })).toThrow(
      /^Ongeldige of ontbrekende configuratie: DB_STATEMENT_TIMEOUT_MS$/,
    );
  });

  it.each([0, -5, Number.NaN])('maakPool weigert een statement_timeout van %s', (waarde) => {
    expect(() => maakPool(verbinding, vlietdorp, undefined, 5000, waarde)).toThrow(/statement_timeout/);
  });

  it('databasesVanDeApi leest de variabele bij de start, en weigert een ongeldige', async () => {
    const databases = databasesVanDeApi(configuratie, { DB_STATEMENT_TIMEOUT_MS: '200' });
    expect(databases.gemeenten).toEqual(['vlietdorp', 'heuvelstad']);
    await databases.onModuleDestroy();
    expect(() => databasesVanDeApi(configuratie, { DB_STATEMENT_TIMEOUT_MS: '0' })).toThrow(/DB_STATEMENT_TIMEOUT_MS/);
  });

  it('elke module van de API maakt haar verbindingen met die grens', () => {
    const bron = join(import.meta.dirname, '..');
    const modules = readdirSync(bron, { recursive: true, encoding: 'utf8' }).filter((b) => b.endsWith('.module.ts'));
    const met = (tekst: string) => modules.filter((b) => readFileSync(join(bron, b), 'utf8').includes(tekst));
    expect(met('new GemeenteDatabases(')).toEqual([]);
    expect(met('databasesVanDeApi(').length).toBeGreaterThanOrEqual(2);
  });
});

describe('een database die geen verbinding geeft (AUD-007)', () => {
  // Poort 1 op deze machine: daar luistert niets.
  const verbinding: Verbinding = {
    host: '127.0.0.1',
    poort: 1,
    database: 'gemeente_vlietdorp',
    gebruiker: 'app_vlietdorp',
    wachtwoord: 'geheim-v',
  };
  const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);

  it('geeft DatabaseOnbereikbaar, met de oorzaak en zonder adres of wachtwoord in de melding', async () => {
    const database = maakPostgresDatabase(verbinding, vlietdorp);
    const fout = await sql`select 1`.execute(database).catch((f: unknown) => f);
    await database.destroy();

    expect(fout).toBeInstanceOf(DatabaseOnbereikbaar);
    expect((fout as Error).message).toBe('Geen verbinding met de database van de gemeente');
    expect((fout as Error).cause).toMatchObject({ code: 'ECONNREFUSED' });
  });

  it('een verzoek wacht hoogstens 7 seconden op een verbinding: korter dan de BFF op de API wacht', async () => {
    const pool = maakPool(verbinding, vlietdorp);
    expect(pool.options.connectionTimeoutMillis).toBe(7000);
    await pool.end();
  });
});
