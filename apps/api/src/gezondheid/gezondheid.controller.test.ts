import 'reflect-metadata';
import { Global, type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { Beschikbaarheid, type Stand } from '../gemeente/beschikbaarheid.js';
import { log } from '../log/log.js';
import { GezondheidModule } from './gezondheid.module.js';

// /health (liveness) en /gereed (readiness; ADR-0014, aanvullingen 2026-12-05 en 2026-12-23). Beide zonder token; de stand per
// gemeente is hier nagebootst: `standen` geeft wat de test zet.
const [vlietdorp, heuvelstad] = ['vlietdorp', 'heuvelstad'].map((g) => parseGemeente(g, [g])) as [
  GemeenteId,
  GemeenteId,
];
let standen: Record<string, Stand>;
let gevraagd = 0;

/** Zoals `GemeenteModule` (globaal), met een nagebootste stand. */
@Global()
@Module({
  providers: [
    {
      provide: Beschikbaarheid,
      useValue: {
        standen: async () => {
          gevraagd += 1;
          return new Map(Object.entries(standen));
        },
      },
    },
  ],
  exports: [Beschikbaarheid],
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
    standen = { [vlietdorp]: 'beschikbaar', [heuvelstad]: 'beschikbaar' };
    gevraagd = 0;
    vi.restoreAllMocks();
  });

  it('GET /health geeft 200 met status ok, zonder token en zonder databasecontact', async () => {
    const antwoord = await fetch(`${basis}/health`);

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ status: 'ok' });
    expect(gevraagd).toBe(0);
  });

  it('GET /gereed geeft 200 als elke gemeente te bedienen is, zonder token', async () => {
    const antwoord = await fetch(`${basis}/gereed`);

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ status: 'gereed' });
    expect(gevraagd).toBe(1);
  });

  it.each<Stand>(['onbereikbaar', 'schema loopt achter'])(
    'GET /gereed blijft 200 als één gemeente niet te bedienen is (%s), en zegt daar niets over (AUD-007)',
    async (stand) => {
      const gewoon = await (await fetch(`${basis}/gereed`)).text();
      standen[vlietdorp] = stand;
      const antwoord = await fetch(`${basis}/gereed`);

      expect(antwoord.status).toBe(200);
      expect(await antwoord.text()).toBe(gewoon);
    },
  );

  it('GET /gereed geeft 503 als geen enkele gemeente te bedienen is, zonder te zeggen waarom; de log meldt het één keer', async () => {
    const regels: string[] = [];
    vi.spyOn(log, 'fout').mockImplementation((...a) => void regels.push(`fout ${a[0]}: ${a[1]}`));
    vi.spyOn(log, 'info').mockImplementation((g, t) => void regels.push(`info ${g}: ${t}`));
    standen = { [vlietdorp]: 'onbereikbaar', [heuvelstad]: 'schema loopt achter' };

    const eerste = await fetch(`${basis}/gereed`);
    expect(eerste.status).toBe(503);
    expect(await eerste.json()).toEqual({ status: 'niet gereed' });
    expect((await fetch(`${basis}/gereed`)).status).toBe(503);
    expect((await fetch(`${basis}/health`)).status).toBe(200);

    standen[heuvelstad] = 'beschikbaar';
    expect((await fetch(`${basis}/gereed`)).status).toBe(200);
    expect((await fetch(`${basis}/gereed`)).status).toBe(200);
    expect(regels).toEqual([
      'fout -: gereedheid: geen enkele gemeente is te bedienen',
      'info -: gereedheid: er is weer een gemeente te bedienen',
    ]);
  });

  it('GET /gereed met een token of een header gemeente geeft hetzelfde: de route kijkt er niet naar', async () => {
    const antwoord = await fetch(`${basis}/gereed`, {
      headers: { authorization: 'Bearer ongeldig', 'x-gemeente': 'heuvelstad' },
    });

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ status: 'gereed' });
  });
});
