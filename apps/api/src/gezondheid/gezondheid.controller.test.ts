import 'reflect-metadata';
import { Global, type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { log } from '../log/log.js';
import { GezondheidModule } from './gezondheid.module.js';

// /health (liveness) en /gereed (readiness, besluit 3; ADR-0014, aanvulling 2026-12-05). Beide zonder token; de
// databases zijn hier nagebootst: `nietBereikbaar` geeft wat de test zet.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
let nietBereikbaar: GemeenteId[] = [];
let gevraagd = 0;

/** Zoals `GemeenteModule` (globaal), met nagebootste databases. */
@Global()
@Module({
  providers: [
    {
      provide: GemeenteDatabases,
      useValue: {
        nietBereikbaar: async () => {
          gevraagd += 1;
          return nietBereikbaar;
        },
      },
    },
  ],
  exports: [GemeenteDatabases],
})
class NepGemeenteModule {}

describe('gezondheid', () => {
  let app: INestApplication;
  let basis: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [NepGemeenteModule, GezondheidModule] }).compile();
    app = module.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    basis = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    nietBereikbaar = [];
    gevraagd = 0;
    vi.restoreAllMocks();
  });

  it('GET /health geeft 200 met status ok, zonder token en zonder databasecontact', async () => {
    const antwoord = await fetch(`${basis}/health`);

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ status: 'ok' });
    expect(gevraagd).toBe(0);
  });

  it('GET /gereed geeft 200 als de database van elke gemeente antwoordt, zonder token', async () => {
    const antwoord = await fetch(`${basis}/gereed`);

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ status: 'gereed' });
    expect(gevraagd).toBe(1);
  });

  it('GET /gereed geeft 503 als een database niet antwoordt, zonder te zeggen welke; de log noemt de gemeente één keer', async () => {
    const waarschuwingen: string[] = [];
    const meldingen: string[] = [];
    vi.spyOn(log, 'waarschuwing').mockImplementation((g, t) => void waarschuwingen.push(`${g}: ${t}`));
    vi.spyOn(log, 'info').mockImplementation((g, t) => void meldingen.push(`${g}: ${t}`));
    nietBereikbaar = [vlietdorp];

    const eerste = await fetch(`${basis}/gereed`);
    const tweede = await fetch(`${basis}/gereed`);

    expect(eerste.status).toBe(503);
    const tekst = await eerste.text();
    expect(JSON.parse(tekst)).toEqual({ status: 'niet gereed' });
    expect(tekst).not.toContain('vlietdorp');
    expect(tweede.status).toBe(503);
    expect(waarschuwingen).toEqual(['vlietdorp: gereedheid: de database antwoordt niet']);

    nietBereikbaar = [];
    expect((await fetch(`${basis}/gereed`)).status).toBe(200);
    expect(meldingen).toEqual(['vlietdorp: gereedheid: de database antwoordt weer']);
  });

  it('GET /gereed met een token of een header gemeente geeft hetzelfde: de route kijkt er niet naar', async () => {
    const antwoord = await fetch(`${basis}/gereed`, {
      headers: { authorization: 'Bearer ongeldig', 'x-gemeente': 'heuvelstad' },
    });

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ status: 'gereed' });
  });
});
