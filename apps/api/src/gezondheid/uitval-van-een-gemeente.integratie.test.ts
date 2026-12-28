import 'reflect-metadata';
import { connect, createServer, type Server, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { laatsteMigratie } from '../database/migraties/index.js';
import { Beschikbaarheid } from '../gemeente/beschikbaarheid.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';
import { logtekst } from '../testhulp/log.testhulp.js';

// AUD-007 (ADR-0014, aanvulling 2026-12-23): de hele API tegen de echte databases, met tussen de API en postgres per gemeente een
// doorgeefluik van deze test. Zo valt één gemeente uit zonder dat de gedeelde omgeving iets merkt (LES-0011).

/** Geeft verbindingen door aan postgres, tot de test het luik dichtdoet of laat hangen. */
class Doorgeefluik {
  readonly #server: Server;
  readonly #sockets = new Set<Socket>();
  #stand: 'open' | 'dicht' | 'hangt' = 'open';

  constructor(host: string, poort: number) {
    this.#server = createServer((binnen) => {
      this.#volg(binnen);
      if (this.#stand === 'dicht') return void binnen.destroy();
      if (this.#stand === 'hangt') return;
      const naar = host.startsWith('/') ? connect(`${host}/.s.PGSQL.${poort}`) : connect(poort, host);
      this.#volg(naar);
      binnen.pipe(naar).pipe(binnen);
      binnen.on('close', () => naar.destroy());
      naar.on('close', () => binnen.destroy());
    });
  }

  #volg(socket: Socket): void {
    this.#sockets.add(socket);
    socket.on('error', () => undefined);
    socket.on('close', () => this.#sockets.delete(socket));
  }

  async open(): Promise<number> {
    await new Promise<void>((klaar) => this.#server.listen(0, '127.0.0.1', klaar));
    return (this.#server.address() as AddressInfo).port;
  }

  /** Bestaande verbindingen vallen weg, zoals bij een database die uitvalt. */
  zet(stand: 'open' | 'dicht' | 'hangt'): void {
    if (stand === this.#stand) return;
    this.#stand = stand;
    for (const socket of this.#sockets) socket.destroy();
  }

  async sluit(): Promise<void> {
    this.zet('dicht');
    await new Promise((klaar) => this.#server.close(klaar));
  }
}

let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
const luiken: Record<string, Doorgeefluik> = {};

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'fatima'],
    ['heuvelstad', 'iris'],
  ]);
  const configuratie = leesConfiguratie(process.env);
  const poorten: Record<string, number> = {};
  for (const { gemeente } of configuratie.gemeenten) {
    luiken[gemeente] = new Doorgeefluik(configuratie.host, configuratie.poort);
    poorten[gemeente] = await luiken[gemeente].open();
  }
  const databases = new GemeenteDatabases(configuratie, (verbinding, gemeente) =>
    maakPostgresDatabase({ ...verbinding, host: '127.0.0.1', poort: poorten[gemeente]! }, gemeente),
  );
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GemeenteDatabases)
    .useValue(databases)
    .overrideProvider(Beschikbaarheid)
    .useValue(new Beschikbaarheid(databases, laatsteMigratie()))
    .compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterEach(() => {
  for (const luik of Object.values(luiken)) luik.zet('open');
  vi.restoreAllMocks();
});

afterAll(async () => {
  await app?.close();
  await Promise.all(Object.values(luiken).map((luik) => luik.sluit()));
});

/** Een melding die niet bestaat: de API vraagt het de database, en schrijft niets. */
async function vraag(gebruiker: string) {
  const begin = performance.now();
  const antwoord = await fetch(`${basis}/meldingen/M-bestaat-niet`, {
    headers: { authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}` },
  });
  return { status: antwoord.status, tekst: await antwoord.text(), ms: performance.now() - begin };
}
const gereed = async () => (await fetch(`${basis}/gereed`)).status;
const health = async () => (await fetch(`${basis}/health`)).status;

function vangLog(): string[] {
  const regels: string[] = [];
  for (const methode of ['log', 'warn', 'error'] as const) {
    vi.spyOn(console, methode).mockImplementation(
      (...a: unknown[]) => void regels.push(logtekst(a.map(String).join(' '))),
    );
  }
  return regels;
}

describe('één gemeente valt uit (AUD-007)', () => {
  it('vooraf: elke gemeente werkt en de API is gereed', async () => {
    expect(await gereed()).toBe(200);
    expect((await vraag('fatima')).status).toBe(404);
    expect((await vraag('iris')).status).toBe(404);
  });

  it('de database van Vlietdorp is weg: 503 voor Vlietdorp, Heuvelstad werkt en de API blijft gereed; daarna herstel', async () => {
    const regels = vangLog();
    luiken['vlietdorp']!.zet('dicht');

    for (let keer = 0; keer < 3; keer += 1) expect(await gereed()).toBe(200);
    const vlietdorp = await vraag('fatima');
    expect(vlietdorp.status).toBe(503);
    expect(vlietdorp.tekst).not.toMatch(/vlietdorp|heuvelstad|database/i);
    expect((await vraag('iris')).status).toBe(404);
    expect(regels.filter((r) => r.includes('gereedheid'))).toEqual([
      'vlietdorp: gereedheid: de database antwoordt niet',
    ]);

    luiken['vlietdorp']!.zet('open');
    expect((await vraag('fatima')).status).toBe(404);
    expect(await gereed()).toBe(200);
    expect(regels.filter((r) => r.includes('gereedheid')).at(-1)).toBe('vlietdorp: gereedheid: weer beschikbaar');
    expect(regels.filter((r) => r.startsWith('heuvelstad'))).toEqual([]);
  });

  it('de database van Vlietdorp hangt, met meer verzoeken dan verbindingen: Heuvelstad wacht niet mee', async () => {
    vangLog();
    luiken['vlietdorp']!.zet('hangt');
    const wachtend = Promise.all(Array.from({ length: 12 }, () => vraag('fatima')));

    const heuvelstad = await vraag('iris');
    expect(heuvelstad.status).toBe(404);
    expect(heuvelstad.ms).toBeLessThan(2000);
    expect(await gereed()).toBe(200);

    // Binnen de tien seconden die de BFF wacht: een duidelijk antwoord in plaats van een verbroken verzoek.
    for (const { status, ms } of await wachtend) {
      expect(status).toBe(503);
      expect(ms).toBeLessThan(9500);
    }
  }, 15_000);

  it('elke database weg: niet gereed, wel levend; komt er één terug, dan weer gereed', async () => {
    const regels = vangLog();
    for (const luik of Object.values(luiken)) luik.zet('dicht');
    expect(await gereed()).toBe(503);
    expect(await health()).toBe(200);
    expect((await vraag('iris')).status).toBe(503);

    luiken['heuvelstad']!.zet('open');
    expect(await gereed()).toBe(200);
    expect(regels.filter((r) => r.startsWith('-:'))).toEqual([
      '-: gereedheid: geen enkele gemeente is te bedienen',
      '-: gereedheid: er is weer een gemeente te bedienen',
    ]);
  });
});
