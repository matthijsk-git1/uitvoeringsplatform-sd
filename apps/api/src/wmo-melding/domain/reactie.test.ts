import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { aanvragenMogelijk, toetsReactie } from './reactie.js';

describe('R-015 de reactie op het verslag (besluiten-briefing-d.md punt 4 en 12)', () => {
  it('alleen "klopt": oplossing en aanvraag zijn niet opgegeven', () => {
    expect(toetsReactie({ verslag: 'klopt' })).toEqual({
      geldig: true,
      reactie: { verslag: 'klopt', oplossing: 'niet opgegeven', aanvraag: 'niet opgegeven' },
    });
  });

  it('drie losse antwoorden: klopt, niet eens, wil aanvragen', () => {
    expect(toetsReactie({ verslag: 'klopt', oplossing: 'niet eens', aanvraag: 'wil aanvragen' })).toEqual({
      geldig: true,
      reactie: { verslag: 'klopt', oplossing: 'niet eens', aanvraag: 'wil aanvragen' },
    });
  });

  it('het verslag-antwoord is verplicht; onbekende waarden zijn ongeldig', () => {
    expect(toetsReactie({})).toEqual({ geldig: false, fout: 'antwoord over het verslag ontbreekt' });
    expect(toetsReactie({ verslag: 'misschien' })).toEqual({
      geldig: false,
      fout: 'onbekend antwoord over het verslag',
    });
    expect(toetsReactie({ verslag: 'klopt', oplossing: 'ja' })).toEqual({
      geldig: false,
      fout: 'onbekend antwoord over de oplossing',
    });
    expect(toetsReactie({ verslag: 'klopt', aanvraag: 'nee' })).toEqual({
      geldig: false,
      fout: 'onbekend antwoord over de aanvraag',
    });
  });
});

describe('R-016 aanvragen mogelijk (B-001 art. 2.3.2 lid 9)', () => {
  const einde = kalenderdatum('2026-11-09');

  it('nadat het onderzoek is uitgevoerd', () => {
    expect(aanvragenMogelijk(kalenderdatum('2026-10-26'), einde, kalenderdatum('2026-10-28'))).toEqual({
      mogelijk: true,
      reden: 'onderzoek uitgevoerd',
    });
  });

  it('niet uitgevoerd en de termijn nog niet voorbij: nog niet', () => {
    expect(aanvragenMogelijk(null, einde, kalenderdatum('2026-11-09'))).toEqual({ mogelijk: false, reden: null });
  });

  it('niet uitgevoerd en de termijn voorbij: wel', () => {
    expect(aanvragenMogelijk(null, einde, kalenderdatum('2026-11-10'))).toEqual({
      mogelijk: true,
      reden: 'onderzoekstermijn voorbij',
    });
  });

  it('zonder te bepalen einde en niet uitgevoerd: nog niet', () => {
    expect(aanvragenMogelijk(null, null, kalenderdatum('2027-12-31'))).toEqual({ mogelijk: false, reden: null });
  });
});
