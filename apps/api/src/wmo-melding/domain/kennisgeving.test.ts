import { describe, expect, it } from 'vitest';
import {
  aanDeBeurt,
  afgerond,
  besluit,
  kennisgevingsmail,
  linkNaarBericht,
  opnieuwAlsMisluktVoor,
  teLaat,
  uiterlijk,
} from './kennisgeving.js';

// GC-051: de bevestiging wordt op vrijdag 2026-11-20 om 14:00 Nederlandse tijd (13:00 UTC) toegankelijk.
const TOEGANKELIJK = '2026-11-20T13:00:00.000Z';

describe('R-021 de kennisgeving per e-mail (B-007 art. 2:10 lid 1, ADR-0031)', () => {
  it('uiterlijk 48 klokuren na toegankelijk: zondag 2026-11-22 14:00, niet maandag (B-006 art. 4 onder a)', () => {
    expect(uiterlijk(TOEGANKELIJK)).toBe('2026-11-22T13:00:00.000Z');
  });

  it('[A] 48 uur verstreken tijd, ook over de overgang naar wintertijd (2026-10-25)', () => {
    // Vrijdag 23 oktober 14:00 zomertijd (12:00 UTC): 48 uur later is zondag 13:00 wintertijd.
    expect(uiterlijk('2026-10-23T12:00:00.000Z')).toBe('2026-10-25T12:00:00.000Z');
  });

  it('te laat pas na het uiterlijke tijdstip', () => {
    expect(teLaat(TOEGANKELIJK, '2026-11-22T13:00:00.000Z')).toBe(false);
    expect(teLaat(TOEGANKELIJK, '2026-11-22T13:00:00.001Z')).toBe(true);
  });

  describe('aan de beurt', () => {
    it('vanaf het moment dat het bericht toegankelijk is', () => {
      expect(aanDeBeurt(TOEGANKELIJK, [], '2026-11-20T12:59:59.999Z')).toBe(false);
      expect(aanDeBeurt(TOEGANKELIJK, [], TOEGANKELIJK)).toBe(true);
    });

    it('niet meer na een verzending of na bewust niet versturen', () => {
      for (const uitkomst of ['verstuurd', 'niet verstuurd'] as const) {
        const pogingen = [{ uitkomst, tijdstip: '2026-11-20T13:01:00.000Z' }];
        expect(afgerond(pogingen)).toBe(true);
        expect(aanDeBeurt(TOEGANKELIJK, pogingen, '2026-11-25T00:00:00.000Z')).toBe(false);
      }
    });

    it('na een mislukte poging pas na 5 minuten opnieuw, ook na de 48 uur', () => {
      const pogingen = [
        { uitkomst: 'mislukt', tijdstip: '2026-11-20T13:01:00.000Z' },
        { uitkomst: 'mislukt', tijdstip: '2026-11-20T13:06:00.000Z' },
      ] as const;
      expect(afgerond(pogingen)).toBe(false);
      expect(aanDeBeurt(TOEGANKELIJK, pogingen, '2026-11-20T13:10:59.999Z')).toBe(false);
      expect(aanDeBeurt(TOEGANKELIJK, pogingen, '2026-11-20T13:11:00.000Z')).toBe(true);
      expect(aanDeBeurt(TOEGANKELIJK, pogingen, '2026-11-23T00:00:00.000Z')).toBe(true);
      expect(opnieuwAlsMisluktVoor('2026-11-20T13:11:00.000Z')).toBe('2026-11-20T13:06:00.000Z');
    });
  });

  describe('besluit op de laatste voorkeur', () => {
    it('adres opgegeven en niet afgemeld (GC-051): versturen naar dat adres', () => {
      expect(besluit({ adres: 'kees.dehoop@example.org', wilKennisgeving: true })).toEqual({
        versturen: true,
        adres: 'kees.dehoop@example.org',
      });
    });

    it('afgemeld: niet versturen, ook met een adres', () => {
      expect(besluit({ adres: 'kees.dehoop@example.org', wilKennisgeving: false })).toEqual({
        versturen: false,
        reden: 'afgemeld',
      });
    });

    it('nooit een voorkeur opgegeven: de wettelijke standaard, maar zonder adres niet te versturen', () => {
      expect(besluit(undefined)).toEqual({ versturen: false, reden: 'geen adres' });
    });

    // KG9, ADR-0031 aanvulling 2026-11-14: na een herstel is de voorkeur uit de back-up niet te vertrouwen.
    it('na een herstel nog niet opnieuw ingesteld: niet versturen, met reden opnieuw instellen', () => {
      expect(besluit({ adres: 'kees.dehoop@example.org', wilKennisgeving: true }, true)).toEqual({
        versturen: false,
        reden: 'opnieuw instellen',
      });
    });

    it('de markering gaat vóór afgemeld en geen adres', () => {
      expect(besluit({ adres: null, wilKennisgeving: false }, true)).toEqual({
        versturen: false,
        reden: 'opnieuw instellen',
      });
      expect(besluit(undefined, true)).toEqual({ versturen: false, reden: 'opnieuw instellen' });
    });

    it('zonder markering verandert er niets', () => {
      expect(besluit({ adres: 'kees.dehoop@example.org', wilKennisgeving: true }, false)).toEqual({
        versturen: true,
        adres: 'kees.dehoop@example.org',
      });
    });
  });

  it('de mail noemt alleen de gemeente en de link naar het bericht, niets over de zaak', () => {
    const mail = kennisgevingsmail('Vlietdorp', 'https://portaal.example/berichten/B-1');
    expect(mail.onderwerp).toBe('Er staat een bericht voor u klaar bij gemeente Vlietdorp');
    expect(mail.tekst).toContain('Er staat een bericht voor u klaar in Mijn Wmo van gemeente Vlietdorp.');
    expect(mail.tekst.split('\n')).toContain('https://portaal.example/berichten/B-1');
  });

  describe('de link naar het bericht zelf (B-007 art. 2:10 lid 2; ADR-0031, aanvulling 2026-12-05)', () => {
    it('het portaal met /berichten/ en het ID van het bericht', () => {
      expect(linkNaarBericht('https://portaal.example', 'B-1')).toBe('https://portaal.example/berichten/B-1');
    });

    it('een / aan het eind van het portaal geeft geen dubbele /', () => {
      expect(linkNaarBericht('https://portaal.example//', 'B-1')).toBe('https://portaal.example/berichten/B-1');
    });

    it('het ID is gecodeerd: een vreemd teken verandert het pad niet', () => {
      expect(linkNaarBericht('https://portaal.example', '../x?y#z')).toBe(
        'https://portaal.example/berichten/..%2Fx%3Fy%23z',
      );
    });
  });
});
