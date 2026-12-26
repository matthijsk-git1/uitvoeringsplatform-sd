import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { betaalkenmerk, betaalstandVan, redenNietVrijgeven } from './betaling.js';

describe('R-069 een betaalopdracht', () => {
  it('heeft een kenmerk van 32 tekens, zonder streepjes: een bank neemt er hoogstens 35 aan (B-099)', () => {
    expect(betaalkenmerk('0A1B2C3D-0000-4000-8000-00000000000F')).toBe('0a1b2c3d00004000800000000000000f');
    expect(betaalkenmerk(randomUUID())).toMatch(/^[0-9a-f]{32}$/);
  });

  it('is klaargezet tot iemand haar vrijgeeft', () => {
    expect(betaalstandVan({ vrijgegeven: false })).toBe('klaargezet');
    expect(betaalstandVan({ vrijgegeven: true })).toBe('vrijgegeven');
  });

  it('geeft wie eraan meewerkte niet vrij', () => {
    expect(redenNietVrijgeven('u-ines', { betrokkenen: ['u-ivo', 'u-ines'] })).toBe('eigen zaak');
    expect(redenNietVrijgeven('u-udo', { betrokkenen: ['u-ivo', 'u-ines'] })).toBeNull();
  });
});
