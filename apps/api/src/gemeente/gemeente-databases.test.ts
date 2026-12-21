import pg from 'pg';
import type { Kysely } from 'kysely';
import { describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { Log } from '../log/log.js';
import { leesConfiguratie, leesLockTimeout } from './configuratie.js';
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

  it('nietBereikbaar: de gemeenten waarvan de database niet of te laat antwoordt, elk met de eigen verbinding', async () => {
    const { databases } = nepDatabases();
    const gevraagd: string[] = [];
    const antwoordt = async (database: Kysely<Schema>) => {
      const { verbinding } = database as unknown as { verbinding: Verbinding };
      gevraagd.push(`${verbinding.gebruiker}@${verbinding.database}`);
      if (verbinding.database === 'gemeente_heuvelstad') throw new Error('verbinding geweigerd');
    };

    expect(await databases.nietBereikbaar(50, antwoordt)).toEqual(['heuvelstad']);
    expect(gevraagd.sort()).toEqual(['app_heuvelstad@gemeente_heuvelstad', 'app_vlietdorp@gemeente_vlietdorp']);
    expect(await databases.nietBereikbaar(50, async () => undefined)).toEqual([]);
    // Antwoordt een database niet, dan wacht de controle niet langer dan de wachttijd.
    const hangt = (database: Kysely<Schema>) =>
      (database as unknown as { verbinding: Verbinding }).verbinding.database === 'gemeente_vlietdorp'
        ? new Promise(() => undefined)
        : Promise.resolve();
    expect(await databases.nietBereikbaar(50, hangt)).toEqual(['vlietdorp']);
  });

  it('nietBereikbaar: zolang een vraag hangt, start een volgende controle geen nieuwe; daarna wel', async () => {
    const { databases } = nepDatabases();
    let gesteld = 0;
    let antwoord: () => void = () => undefined;
    const traag = (database: Kysely<Schema>) => {
      if ((database as unknown as { verbinding: Verbinding }).verbinding.database !== 'gemeente_vlietdorp') {
        return Promise.resolve();
      }
      gesteld += 1;
      return new Promise<void>((klaar) => {
        antwoord = klaar;
      });
    };

    expect(await databases.nietBereikbaar(20, traag)).toEqual(['vlietdorp']);
    expect(await databases.nietBereikbaar(20, traag)).toEqual(['vlietdorp']);
    expect(gesteld).toBe(1);

    antwoord();
    expect(await databases.nietBereikbaar(20, traag)).toEqual([]);
    expect(gesteld).toBe(1);
    // De vorige vraag is klaar: een nieuwe controle stelt een nieuwe vraag.
    const snel = await databases.nietBereikbaar(20, async () => undefined);
    expect(snel).toEqual([]);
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

describe('maakPool: een verbinding die in gebruik is (LES-0012)', () => {
  it('valt een verbinding weg terwijl ze in gebruik is, dan stopt het proces niet: elke verbinding heeft een luisteraar', async () => {
    const regels: string[] = [];
    const logboek = new Log({ info: () => undefined, waarschuwing: () => undefined, fout: (r) => regels.push(r) });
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
