import { describe, expect, it } from 'vitest';
import { adresNaInloggen, doelUitVerzoek, ZAAKSCHERMEN } from './doel-na-inloggen.js';

// Na het inloggen bij het bericht uit de kennisgeving (portaal), of terug bij de zaak (werkplek) (ADR-0018 en ADR-0026,
// aanvulling 2026-12-05; ADR-0018, aanvulling 2026-12-25; dreigingsmodel kennisgeving KG12). Eerst wat geweigerd moet
// worden (LES-0007).
const GEEN_NUMMER: [string, unknown][] = [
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
  ['twee waarden', ['B-1', 'B-2']],
  ['een object', { x: 'B-1' }],
  ['niets', undefined],
];

describe('het portaal: het bericht als doel na het inloggen', () => {
  const doel = (bericht: unknown) => doelUitVerzoek('portaal', { bericht });

  it('neemt een ID van letters, cijfers en streepjes aan, tot en met 100 tekens', () => {
    expect(doel('B-2f9c0d3e-1a2b-4c5d-8e9f-0a1b2c3d4e5f')).toBe('/berichten/B-2f9c0d3e-1a2b-4c5d-8e9f-0a1b2c3d4e5f');
    expect(doel('B'.repeat(100))).toBe(`/berichten/${'B'.repeat(100)}`);
  });

  it.each(GEEN_NUMMER)('weigert %s: geen doel', (_soort, waarde) => {
    expect(doel(waarde)).toBeUndefined();
  });

  it('kent geen schermen van de werkplek', () => {
    expect(doelUitVerzoek('portaal', { scherm: 'verslag', zaak: 'M-1' })).toBeUndefined();
  });
});

describe('de werkplek: terug naar dezelfde zaak na het inloggen (AUD-064)', () => {
  const doel = (scherm: unknown, zaak: unknown) => doelUitVerzoek('werkplek', { scherm, zaak });

  it('bouwt het pad zelf uit de naam van het scherm en het nummer', () => {
    expect(doel('melding', 'M-1')).toBe('/meldingen/M-1');
    expect(doel('verslag', 'M-1')).toBe('/meldingen/M-1/verslag');
    expect(doel('jeugdbesluit', 'JA-1')).toBe('/jeugd/aanvragen/JA-1/besluit');
  });

  it.each(GEEN_NUMMER)('weigert als nummer %s: geen doel', (_soort, waarde) => {
    expect(doel('verslag', waarde)).toBeUndefined();
  });

  it.each([
    ['een onbekend scherm', 'uitloggen'],
    ['een pad', '/meldingen/M-1'],
    ['een adres', 'https://elders.example'],
    ['een eigenschap van elk object', 'constructor'],
    ['twee waarden', ['melding', 'verslag']],
    ['niets', undefined],
  ])('weigert als scherm %s: geen doel', (_soort, scherm) => {
    expect(doel(scherm, 'M-1')).toBeUndefined();
  });

  it('kent geen berichten', () => {
    expect(doelUitVerzoek('werkplek', { bericht: 'B-1' })).toBeUndefined();
  });

  it('kent precies de schermen die de werkplek meegeeft, met hetzelfde pad', async () => {
    const werkplek = (await import(new URL('../../../werkplek/src/zaakdoel.ts', import.meta.url).href)) as {
      ZAAKSCHERMEN: Record<string, string>;
    };
    expect(Object.fromEntries(ZAAKSCHERMEN)).toEqual(werkplek.ZAAKSCHERMEN);
  });
});

describe('het adres na het inloggen', () => {
  it('de app zelf, of het doel in de app; nooit een andere origin', () => {
    expect(adresNaInloggen('https://localhost:5174', undefined)).toBe('https://localhost:5174/');
    expect(adresNaInloggen('https://localhost:5174', '/berichten/B-1')).toBe('https://localhost:5174/berichten/B-1');
    for (const scherm of ZAAKSCHERMEN.keys()) {
      const adres = new URL(
        adresNaInloggen('https://localhost:5173', doelUitVerzoek('werkplek', { scherm, zaak: 'M-1' })),
      );
      expect(adres.origin).toBe('https://localhost:5173');
      expect(adres.pathname).toContain('/M-1');
    }
  });
});
