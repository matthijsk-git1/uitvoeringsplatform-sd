import { describe, expect, it } from 'vitest';
import { adresNaInloggen, berichtUitVerzoek } from './doel-na-inloggen.js';

// Na het inloggen bij het bericht uit de kennisgeving (ADR-0031, aanvulling 2026-12-05, V1; ADR-0018 en ADR-0026,
// aanvulling 2026-12-05; dreigingsmodel kennisgeving KG12). Eerst wat geweigerd moet worden (LES-0007).
describe('het bericht als doel na het inloggen', () => {
  it('het portaal neemt een ID van letters, cijfers en streepjes aan', () => {
    expect(berichtUitVerzoek('portaal', 'B-2f9c0d3e-1a2b-4c5d-8e9f-0a1b2c3d4e5f')).toBe(
      'B-2f9c0d3e-1a2b-4c5d-8e9f-0a1b2c3d4e5f',
    );
    expect(berichtUitVerzoek('portaal', 'B-HERSTEL-1')).toBe('B-HERSTEL-1');
  });

  it.each([
    ['een adres', 'https://elders.example'],
    ['een adres zonder schema', '//elders.example'],
    ['een backslash', '/\\elders.example'],
    ['een pad omhoog', '../x'],
    ['een gecodeerde slash', 'B-1%2F..%2Fx'],
    ['een punt', 'B-1.x'],
    ['een spatie', 'B 1'],
    ['een regeleinde', 'B-1\r\nLocation: https://elders.example'],
    ['leeg', ''],
    ['te lang', 'B'.repeat(101)],
  ])('weigert %s: geen doel', (_soort, waarde) => {
    expect(berichtUitVerzoek('portaal', waarde)).toBeUndefined();
  });

  it('weigert meer dan één waarde, of iets anders dan tekst', () => {
    expect(berichtUitVerzoek('portaal', ['B-1', 'B-2'])).toBeUndefined();
    expect(berichtUitVerzoek('portaal', { x: 'B-1' })).toBeUndefined();
    expect(berichtUitVerzoek('portaal', undefined)).toBeUndefined();
  });

  it('precies 100 tekens mag nog', () => {
    expect(berichtUitVerzoek('portaal', 'B'.repeat(100))).toBe('B'.repeat(100));
  });

  it('de werkplek kent geen berichten: nooit een doel', () => {
    expect(berichtUitVerzoek('werkplek', 'B-1')).toBeUndefined();
  });

  it('het adres na het inloggen: de app zelf, of het bericht in de app; nooit een andere origin', () => {
    expect(adresNaInloggen('https://localhost:5174', undefined)).toBe('https://localhost:5174/');
    expect(adresNaInloggen('https://localhost:5174', 'B-1')).toBe('https://localhost:5174/berichten/B-1');
    for (const bericht of [undefined, 'B-1', 'B'.repeat(100)]) {
      expect(new URL(adresNaInloggen('https://localhost:5174', bericht)).origin).toBe('https://localhost:5174');
    }
  });
});
