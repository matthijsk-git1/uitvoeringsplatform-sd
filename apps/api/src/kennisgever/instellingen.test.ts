import { describe, expect, it } from 'vitest';
import { leesKennisgeverInstellingen, weergavenaam } from './instellingen.js';

const geldig = { SMTP_HOST: 'mailpit', SMTP_PORT: '1025', PORTAAL_URL: 'https://localhost:5174/' };

describe('instellingen van de kennisgever (ADR-0031)', () => {
  it('standaard met TLS, elke minuut, en de berichten in het portaal', () => {
    expect(leesKennisgeverInstellingen(geldig)).toEqual({
      smtp: { host: 'mailpit', poort: 1025, tls: true, afzender: 'geen-antwoord@uitvoeringsplatform.example' },
      berichtenUrl: 'https://localhost:5174/berichten',
      intervalSeconden: 60,
    });
  });

  it('zonder TLS alleen als dat er uitdrukkelijk staat', () => {
    expect(leesKennisgeverInstellingen({ ...geldig, SMTP_TLS: 'nee' }).smtp.tls).toBe(false);
    expect(() => leesKennisgeverInstellingen({ ...geldig, SMTP_TLS: 'false' })).toThrow(/SMTP_TLS/);
  });

  it('noemt een ontbrekende of ongeldige variabele, niet de waarde', () => {
    expect(() => leesKennisgeverInstellingen({ ...geldig, SMTP_HOST: undefined })).toThrow(/SMTP_HOST/);
    expect(() => leesKennisgeverInstellingen({ ...geldig, PORTAAL_URL: 'javascript:alert(1)' })).toThrow(
      /^Ongeldige of ontbrekende configuratie: PORTAAL_URL$/,
    );
  });

  it('de gemeente zoals de BFF hem noemt', () => {
    expect(weergavenaam('vlietdorp')).toBe('Vlietdorp');
  });
});
