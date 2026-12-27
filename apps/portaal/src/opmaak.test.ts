import { describe, expect, it } from 'vitest';
import { paginaUitPad } from './opmaak';

// Welke pagina een adres noemt (AUD-094): een onbekend of beschadigd adres is geen "Mijn zaken" en geen fout.

describe('paginaUitPad', () => {
  it.each([
    ['/', { soort: 'mijn zaken' }],
    ['/melden/', { soort: 'melden' }],
    ['/meldingen/M%201', { soort: 'zaak', id: 'M 1' }],
    ['/meldingen/M-1/verslag', { soort: 'verslag', id: 'M-1' }],
    ['/meldingen/M-1/correcties/C-1', { soort: 'correctie', id: 'M-1', correctie: 'C-1' }],
    ['/bijstand/aanvragen/', { soort: 'bijstand aanvragen' }],
    ['/bijstand/aanvragen/IA-1', { soort: 'bijstandsaanvraag', id: 'IA-1' }],
    ['/berichten/B-1', { soort: 'bericht', id: 'B-1' }],
  ])('%s', (pad, pagina) => {
    expect(paginaUitPad(pad)).toEqual(pagina);
  });

  it.each([
    '/bestaat/niet',
    '/meldingen',
    '/meldingen/M-1/onbekend',
    '/meldingen/%E0',
    '/meldingen/%E0/verslag',
    '/meldingen/%E0/aanvragen',
    '/meldingen/M-1/correcties/%E0',
    '/berichten/%E0',
    '/jeugd/aanvragen/%E0',
    '/bijstand/aanvragen/%E0',
  ])('%s: niet gevonden', (pad) => {
    expect(paginaUitPad(pad)).toEqual({ soort: 'niet gevonden' });
  });
});
