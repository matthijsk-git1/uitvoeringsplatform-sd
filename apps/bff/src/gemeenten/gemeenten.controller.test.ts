import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesConfiguratie } from '../configuratie.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { GemeentenModule } from './gemeenten.module.js';

describe('GET /auth/gemeenten', () => {
  let app: INestApplication;
  let basis: string;

  beforeAll(async () => {
    const configuratie = leesConfiguratie({
      GEMEENTEN: 'vlietdorp,heuvelstad',
      KEYCLOAK_URL: 'http://127.0.0.1:8080',
      API_URL: 'http://127.0.0.1:3000',
      WERKPLEK_URL: 'http://localhost:5173',
      WERKPLEK_CLIENT_SECRET_VLIETDORP: 'geheim-v',
      WERKPLEK_CLIENT_SECRET_HEUVELSTAD: 'geheim-h',
    });
    const module = await Test.createTestingModule({ imports: [GemeentenModule.met(configuratie)] }).compile();
    app = module.createNestApplication({ logger: false });
    pasInstellingenToe(app, configuratie);
    await app.listen(0, '127.0.0.1');
    basis = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  it('noemt de gemeenten waarbij je kunt inloggen, in de volgorde van GEMEENTEN', async () => {
    const antwoord = await fetch(`${basis}/auth/gemeenten`);

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual([
      { id: 'vlietdorp', naam: 'Vlietdorp' },
      { id: 'heuvelstad', naam: 'Heuvelstad' },
    ]);
  });

  it('verraadt geen issuer, secret of framework', async () => {
    const antwoord = await fetch(`${basis}/auth/gemeenten`);
    const tekst = await antwoord.text();

    expect(tekst).not.toContain('realms');
    expect(tekst).not.toContain('geheim');
    expect(antwoord.headers.get('x-powered-by')).toBeNull();
  });
});
