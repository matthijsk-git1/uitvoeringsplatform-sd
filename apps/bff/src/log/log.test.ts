import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GEEN_GEMEENTE, logregel, soortVan } from './log.js';
import { NestLog } from './nest-log.js';
import { metVerzoeknummer } from './verzoeknummer.js';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('de log van de BFF (ADR-0003)', () => {
  it('JSON met tijd, niveau en gemeente, en binnen een verzoek het nummer (AUD-009)', () => {
    vi.useFakeTimers({ now: new Date('2026-12-25T09:30:00Z') });
    expect(logregel('info', 'vlietdorp', 'tekst')).toBe(
      '{"tijd":"2026-12-25T09:30:00.000Z","niveau":"info","gemeente":"vlietdorp","tekst":"tekst"}',
    );
    expect(
      JSON.parse(metVerzoeknummer('7K2M-Q9XD-4TWH', () => logregel('info', GEEN_GEMEENTE, 'tekst'))),
    ).toMatchObject({
      gemeente: '-',
      verzoek: '7K2M-Q9XD-4TWH',
    });
  });

  it('van een fout de soort en de plek in de code, nooit de melding', () => {
    const regel = logregel('fout', 'vlietdorp', 'tekst', new TypeError('adres a@b.example'));
    expect(JSON.parse(regel)).toMatchObject({
      soort: 'TypeError',
      plek: expect.arrayContaining([expect.stringMatching(/^log\/log\.test\.ts:\d+$/)]) as unknown,
    });
    expect(regel).not.toContain('a@b.example');
  });

  it('van een fout alleen de naam en een code die op een woord lijkt, nooit de melding', () => {
    expect(soortVan(Object.assign(new Error('adres a@b.example'), { code: 'ECONNRESET' }))).toBe('Error (ECONNRESET)');
    expect(soortVan(Object.assign(new Error('x'), { name: 'met spatie', code: 'a b' }))).toBe('Error');
    expect(soortVan('tekst')).toBe('string');
    // Zo faalt `fetch`: de fout van de verbinding is de oorzaak.
    const oorzaak = Object.assign(new Error('connect'), { code: 'ECONNREFUSED' });
    expect(soortVan(new TypeError('fetch failed', { cause: oorzaak }))).toBe('TypeError (ECONNREFUSED)');
  });

  it('wat NestJS zelf logt, heeft dezelfde vorm', () => {
    const regels: unknown[] = [];
    vi.spyOn(console, 'error').mockImplementation((regel: string) => void regels.push(JSON.parse(regel)));
    new NestLog().error(new Error('Ongeldige of ontbrekende configuratie: API_URL'));
    expect(regels).toMatchObject([
      { niveau: 'fout', gemeente: '-', tekst: 'Ongeldige of ontbrekende configuratie: API_URL', soort: 'Error' },
    ]);
  });
});

describe('wat de BFF en de API allebei hebben, is gelijk (ADR-0018)', () => {
  it.each(['plek.ts', 'verzoeknummer.ts'])('%s', (bestand) => {
    const inApi = join(import.meta.dirname, '../../../api/src/log', bestand);
    expect(readFileSync(join(import.meta.dirname, bestand), 'utf8')).toBe(readFileSync(inApi, 'utf8'));
  });
});
