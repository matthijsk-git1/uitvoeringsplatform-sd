import { describe, expect, it } from 'vitest';
import { BERICHTSOORTEN } from './bericht.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  aanDeBeurt,
  afgerond,
  besluit,
  kennisgevingsmail,
  LID_2_VANAF,
  linkNaarBericht,
  opnieuwAlsMisluktVoor,
  teLaat,
  uiterlijk,
  zakenZonderEmail,
} from '../../kennisgeving/domain/kennisgeving.js';
import { type BerichtVoorDeMail, KENNISGEVINGSTEKST, tekstVoor } from './kennisgeving.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

/** De mail zoals de kennisgever haar voor een bericht van de Wmo maakt. */
const wmoMail = (gemeente: string, link: string, bericht: BerichtVoorDeMail, peildatum: Kalenderdatum) =>
  kennisgevingsmail(gemeente, link, tekstVoor(bericht), peildatum, 'Mijn Wmo');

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

  it('voor de teamleider: elke zaak met een te laat bericht één keer, het oudste bericht eerst (AUD-045)', () => {
    const bericht = (zaak: string, toegankelijkOp: string) => ({
      zaak,
      zaaknummer: zaaknummerBij(zaak),
      toegankelijkOp,
    });
    const open = [
      bericht('M-2', '2026-11-20T13:00:00.000Z'),
      bericht('M-1', '2026-11-19T13:00:00.000Z'),
      bericht('M-3', '2026-11-18T13:00:00.000Z'),
      bericht('M-1', '2026-11-17T13:00:00.000Z'),
    ];
    const m = (nummer: number) => ({ id: `M-${nummer}`, zaaknummer: `2027-00000${nummer}` });
    expect(zakenZonderEmail(open, '2026-11-22T13:00:00.000Z')).toEqual([m(1), m(3)]);
    expect(zakenZonderEmail(open, '2026-11-22T13:00:00.001Z')).toEqual([m(1), m(3), m(2)]);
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

  const LINK = 'https://portaal.example/berichten/B-1';
  const BEVESTIGING: BerichtVoorDeMail = {
    soort: 'ontvangstbevestiging',
    onderzoekTot: kalenderdatum('2027-02-19'),
    planTot: kalenderdatum('2027-01-15'),
  };
  const OPNIEUW: BerichtVoorDeMail = { soort: 'voorkeur opnieuw instellen' };

  describe('vóór 2027-01-01: alleen dat er een bericht klaarstaat (art. 2:10 lid 1)', () => {
    it('de mail noemt alleen de gemeente en de link naar het bericht, niets over de zaak', () => {
      const mail = wmoMail('Vlietdorp', LINK, BEVESTIGING, kalenderdatum('2026-12-31'));
      expect(mail.onderwerp).toBe('Er staat een bericht voor u klaar bij gemeente Vlietdorp');
      expect(mail.tekst).toContain('Er staat een bericht voor u klaar in Mijn Wmo van gemeente Vlietdorp.');
      expect(mail.tekst.split('\n')).toContain(LINK);
      expect(mail.tekst).not.toContain('melding');
      expect(mail.tekst).not.toContain('2027');
    });
  });

  describe('vanaf 2027-01-01: wat het is, wat het betekent en de termijn (art. 2:10 lid 2; besluit 15, optie b)', () => {
    it('art. 2:10 lid 2 geldt vanaf 2027-01-01 (Stb. 2024, 321, punt 4)', () => {
      expect(LID_2_VANAF).toBe('2027-01-01');
    });

    it('een ontvangstbevestiging: wat het is, het einde van het onderzoek en de plangelegenheid, en de link', () => {
      const mail = wmoMail('Vlietdorp', LINK, BEVESTIGING, kalenderdatum('2027-01-01'));
      const regels = mail.tekst.split('\n');
      expect(mail.onderwerp).toBe('Er staat een bericht voor u klaar bij gemeente Vlietdorp');
      expect(regels).toContain('Wat het is: Bevestiging dat wij uw melding voor ondersteuning hebben ontvangen.');
      expect(regels).toContain(
        'Wat het betekent: De gemeente onderzoekt uw situatie. Dat onderzoek is uiterlijk op 19 februari 2027 klaar ' +
          '(Wmo 2015, art. 2.3.2 lid 1).',
      );
      expect(regels).toContain(
        'Termijn: U kunt een persoonlijk plan indienen, in elk geval tot en met 15 januari 2027 ' +
          '(Wmo 2015, art. 2.3.2 lid 2).',
      );
      expect(regels).toContain(LINK);
    });

    it('voorkeur opnieuw instellen: wat het is en wat het betekent, zonder termijn', () => {
      const mail = wmoMail('Heuvelstad', LINK, OPNIEUW, kalenderdatum('2027-03-01'));
      const regels = mail.tekst.split('\n');
      expect(regels).toContain('Wat het is: Uw keuze voor e-mail moet opnieuw worden ingesteld.');
      expect(regels).toContain(
        'Wat het betekent: Tot u dat doet, krijgt u geen e-mail als er een nieuw bericht klaarstaat.',
      );
      expect(regels.some((r) => r.startsWith('Termijn:'))).toBe(false);
      expect(regels).toContain(LINK);
    });

    it('een verslag, versie 1 (V-KG5): wat het is, dat het onderzoek is uitgevoerd en een aanvraag kan, geen termijn', () => {
      const mail = wmoMail('Vlietdorp', LINK, { soort: 'verslag', versie: 1 }, kalenderdatum('2027-01-12'));
      const regels = mail.tekst.split('\n');
      expect(mail.onderwerp).toBe('Er staat een bericht voor u klaar bij gemeente Vlietdorp');
      expect(regels).toContain(
        'Wat het is: Het verslag van het onderzoek naar uw situatie (Wmo 2015, art. 2.3.2 lid 8).',
      );
      expect(regels).toContain(
        'Wat het betekent: Het onderzoek is daarmee uitgevoerd. U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 ' +
          'lid 9). In het verslag kunt u laten weten of het klopt, en om een correctie vragen.',
      );
      expect(regels.some((r) => r.startsWith('Termijn:'))).toBe(false);
      expect(regels).toContain(LINK);
    });

    it('een verslag, een latere versie (V-KG6): een nieuwe versie na een correctieverzoek, geen termijn', () => {
      const mail = wmoMail('Vlietdorp', LINK, { soort: 'verslag', versie: 2 }, kalenderdatum('2027-01-19'));
      const regels = mail.tekst.split('\n');
      expect(regels).toContain(
        'Wat het is: Een nieuwe versie van het verslag van het onderzoek, na uw verzoek om correctie.',
      );
      expect(regels).toContain(
        'Wat het betekent: Deze versie vervangt de vorige. U kunt laten weten of deze versie klopt, en opnieuw om ' +
          'een correctie vragen.',
      );
      expect(regels.some((r) => r.startsWith('Termijn:'))).toBe(false);
      expect(mail.tekst).not.toContain('2.3.2 lid 9');
    });

    it('een verslag vóór 2027-01-01: alleen dat er een bericht klaarstaat, zoals elke soort', () => {
      const mail = wmoMail('Vlietdorp', LINK, { soort: 'verslag', versie: 1 }, kalenderdatum('2026-12-31'));
      expect(mail.tekst).not.toContain('verslag');
      expect(mail.tekst.split('\n')).toContain(LINK);
    });

    it('de ontvangstbevestiging van een aanvraag: wat het is en de uiterste datum van de beslissing, zonder termijn (R-025, R-026)', () => {
      const mail = wmoMail(
        'Vlietdorp',
        LINK,
        { soort: 'ontvangstbevestiging aanvraag', beslissingTot: kalenderdatum('2027-02-22') },
        kalenderdatum('2027-02-08'),
      );
      const regels = mail.tekst.split('\n');
      expect(regels).toContain('Wat het is: Bevestiging dat wij uw aanvraag voor ondersteuning hebben ontvangen.');
      expect(regels).toContain(
        'Wat het betekent: De gemeente beslist uiterlijk op 22 februari 2027 op uw aanvraag ' +
          '(Wmo 2015, art. 2.3.5 lid 2).',
      );
      expect(mail.tekst).not.toContain('Termijn:');
      expect(regels).toContain(LINK);
    });

    it('de beschikking: wat het is, dat bezwaar kan, zes weken en de laatste dag; niet wat er is beslist (R-030, GC-151)', () => {
      const mail = wmoMail(
        'Vlietdorp',
        LINK,
        { soort: 'beschikking', bezwaarTot: kalenderdatum('2027-03-30') },
        kalenderdatum('2027-02-15'),
      );
      const regels = mail.tekst.split('\n');
      expect(regels).toContain(
        'Wat het is: Een beschikking: het besluit van de gemeente op uw aanvraag voor ondersteuning.',
      );
      expect(regels).toContain(
        'Wat het betekent: In het bericht leest u wat de gemeente heeft besloten. Bent u het er niet mee eens, dan ' +
          'kunt u bezwaar maken; in het bericht staat hoe.',
      );
      expect(regels).toContain(
        'Termijn: Bezwaar maken kan binnen zes weken na de dag waarop het besluit is bekendgemaakt: tot en met ' +
          '30 maart 2027 (Awb, art. 6:7 en 6:8).',
      );
      // Niet de uitkomst, de voorziening of een naam (dreigingsmodel `besluit.md` BS-I4).
      expect(mail.tekst).not.toMatch(/toegekend|toekenning|huishouden|begeleiding/);
      expect(regels).toContain(LINK);
    });

    it('een ingetrokken aanvraag: dat er een bevestiging is, maar niet dat er is ingetrokken (R-048)', () => {
      const mail = wmoMail('Vlietdorp', LINK, { soort: 'aanvraag ingetrokken' }, kalenderdatum('2027-02-10'));
      const regels = mail.tekst.split('\n');
      expect(regels).toContain('Wat het is: Een bevestiging bij uw aanvraag voor ondersteuning.');
      expect(regels).toContain(
        'Wat het betekent: In het bericht leest u wat de gemeente heeft vastgelegd. U hoeft niets te doen.',
      );
      expect(`${mail.onderwerp} ${mail.tekst}`).not.toMatch(/ingetrokken|intrek/i);
      expect(mail.tekst).not.toContain('Termijn:');
      expect(regels).toContain(LINK);
    });

    it('elke soort bericht heeft een rij in de tabel; een nieuwe soort krijgt pas een kennisgeving met een rij', () => {
      expect(Object.keys(KENNISGEVINGSTEKST).sort()).toEqual([...BERICHTSOORTEN].sort());
    });

    it('de mail noemt geen naam, kenmerk van de melding of hulpvraag; alleen de gemeente, de soort en de datums', () => {
      const mail = wmoMail('Vlietdorp', LINK, BEVESTIGING, kalenderdatum('2027-01-08'));
      expect(mail.tekst).not.toMatch(/M-\d|BSN|hulpvraag/i);
    });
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
