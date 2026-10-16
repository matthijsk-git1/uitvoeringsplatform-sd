import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GezondheidModule } from './gezondheid.module.js';

describe('GET /health', () => {
  let app: INestApplication;
  let basis: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [GezondheidModule] }).compile();
    app = module.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    basis = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  it('geeft 200 met status ok, zonder token', async () => {
    const antwoord = await fetch(`${basis}/health`);

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ status: 'ok' });
  });
});
