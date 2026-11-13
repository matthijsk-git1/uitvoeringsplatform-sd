import 'reflect-metadata';
import { Body, Controller, HttpCode, type INestApplication, Module, Post, Put } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pasInstellingenToe } from './app-instellingen.js';

// De grens van de body op de routes van het verslag (dreigingsmodel verslag D2, VS4). Een test-controller
// geeft terug hoeveel onderwerpen hij kreeg; zo toetst dit alleen de grens, niet het domein.
@Controller()
class TestController {
  @Put('meldingen/:id/verslag')
  bijwerken(@Body() body: { onderwerpen: unknown[] }) {
    return { onderwerpen: body.onderwerpen.length };
  }

  @Post('meldingen/:id/verslag/correcties/:correctie/verwerken')
  @HttpCode(200)
  verwerken(@Body() body: { onderwerpen: unknown[] }) {
    return { onderwerpen: body.onderwerpen.length };
  }

  @Post('meldingen/:id/oppakken')
  oppakken() {
    return {};
  }
}

@Module({ controllers: [TestController] })
class TestModule {}

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

/** Een vol concept binnen de grenzen van het domein: zeven keer 10.000 tekens, in tekens van 3 bytes. */
const volConcept = () =>
  JSON.stringify({
    onderwerpen: LETTERS.map((letter) => ({ letter, inhoud: '€'.repeat(10_000), herkomst: '€'.repeat(200) })),
  });

/**
 * Het grootste wat Zod bij zeven onderwerpen doorlaat: elk veld op zijn maximum, in tekens die JSON als
 * \uXXXX schrijft (6 bytes per teken). Een inhoud van alleen witruimte wordt leeg, dus ook een reden mag.
 */
const grootstMogelijk = () =>
  JSON.stringify({
    onderwerpen: LETTERS.map(() => ({
      letter: '\u0001'.repeat(8),
      inhoud: '\u000b'.repeat(20_000),
      nietVanToepassing: { reden: '\u0001'.repeat(2_000) },
      herkomst: '\u0001'.repeat(400),
    })),
  });

let app: INestApplication;
let basis: string;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [TestModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
});

const stuur = (methode: string, pad: string, body: string) =>
  fetch(`${basis}${pad}`, { method: methode, headers: { 'content-type': 'application/json' }, body });

describe('de body van het verslag (dreigingsmodel verslag D2, VS4)', () => {
  it('een vol concept in tekens van 3 bytes komt boven 100 kB en past toch', async () => {
    const concept = volConcept();
    expect(Buffer.byteLength(concept)).toBeGreaterThan(100 * 1024);

    const bijwerken = await stuur('PUT', '/meldingen/M-1/verslag', concept);
    const verwerken = await stuur('POST', '/meldingen/M-1/verslag/correcties/C-1/verwerken', concept);

    expect([bijwerken.status, verwerken.status]).toEqual([200, 200]);
    expect(await bijwerken.json()).toEqual({ onderwerpen: 7 });
  });

  it('ook het grootste wat Zod bij zeven onderwerpen doorlaat, past; en blijft onder 1 MB (nginx)', async () => {
    const concept = grootstMogelijk();
    expect(Buffer.byteLength(concept)).toBeLessThan(1024 * 1024);

    expect((await stuur('PUT', '/meldingen/M-1/verslag', concept)).status).toBe(200);
  });

  it('boven 1 MB: 413; elders blijft 100 kB; een POST op het pad van PUT krijgt geen grote body', async () => {
    const teGroot = JSON.stringify({ onderwerpen: [{ letter: 'a', inhoud: 'x'.repeat(1024 * 1024) }] });
    const tweehonderdKb = JSON.stringify({ x: 'y'.repeat(200 * 1024) });

    expect((await stuur('PUT', '/meldingen/M-1/verslag', teGroot)).status).toBe(413);
    expect((await stuur('POST', '/meldingen/M-1/oppakken', tweehonderdKb)).status).toBe(413);
    expect((await stuur('POST', '/meldingen/M-1/verslag', tweehonderdKb)).status).toBe(413);
  });
});
