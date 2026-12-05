import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isLevend, leesHartslag, leesHartslagInstellingen, maximaleLeeftijdMs, schrijfHartslag } from './hartslag.js';

// De hartslag van de kennisgever (ADR-0031, aanvulling 2026-12-05). Tijden expliciet, niet de systeemklok.
const NU = Date.parse('2026-12-05T10:00:00.000Z');

describe('hartslag van de kennisgever', () => {
  let map: string;
  beforeEach(async () => {
    map = await mkdtemp(join(tmpdir(), 'hartslag-'));
  });
  afterEach(async () => {
    await rm(map, { recursive: true, force: true });
  });

  it('zonder KENNISGEVER_HARTSLAG geen pad; het interval zoals de kennisgever het leest', () => {
    expect(leesHartslagInstellingen({})).toEqual({ pad: undefined, intervalSeconden: 60 });
    expect(
      leesHartslagInstellingen({ KENNISGEVER_HARTSLAG: '/run/k/hartslag', KENNISGEVER_INTERVAL_SECONDEN: '15' }),
    ).toEqual({ pad: '/run/k/hartslag', intervalSeconden: 15 });
    expect(() => leesHartslagInstellingen({ KENNISGEVER_INTERVAL_SECONDEN: 'nul' })).toThrow(
      /KENNISGEVER_INTERVAL_SECONDEN/,
    );
  });

  it('levend tot drie keer het interval plus twee minuten; daarna niet', () => {
    expect(maximaleLeeftijdMs(15)).toBe(165_000);
    expect(isLevend(String(NU), NU, 15)).toBe(true);
    expect(isLevend(String(NU - 165_000), NU, 15)).toBe(true);
    expect(isLevend(String(NU - 165_001), NU, 15)).toBe(false);
  });

  it('zonder hartslag of met iets anders dan een getal: niet levend', () => {
    expect(isLevend(undefined, NU, 15)).toBe(false);
    expect(isLevend('', NU, 15)).toBe(false);
    expect(isLevend('gisteren', NU, 15)).toBe(false);
    expect(isLevend('-5', NU, 15)).toBe(false);
  });

  it('schrijven en lezen: alleen het tijdstip; een bestand dat er niet is, is geen hartslag', async () => {
    const pad = join(map, 'hartslag');

    expect(await leesHartslag(pad)).toBeUndefined();
    await schrijfHartslag(pad, NU);
    expect(await leesHartslag(pad)).toBe(String(NU));
    expect(isLevend(await leesHartslag(pad), NU + 1000, 60)).toBe(true);

    await writeFile(pad, String(NU - 10 * 60_000));
    expect(isLevend(await leesHartslag(pad), NU, 60)).toBe(false);
  });
});
