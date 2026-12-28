import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  afTeHandelen,
  betaaldagfout,
  betaalkenmerk,
  type Betaalopdracht,
  type Betaalpoging,
  betaalstandVan,
  betalenUiterlijk,
  isBetaald,
  isDringend,
  opnieuwVanaf,
  redenNietKoppelen,
  redenNietVrijgeven,
  rekeningVervolg,
  SYSTEEMSTANDEN,
} from './betaling.js';

const poging = (nummer: number, tijdstip: string, anders: Partial<Betaalpoging> = {}): Betaalpoging => ({
  nummer,
  tijdstip,
  nietBekend: true,
  opnieuwBesloten: false,
  ...anders,
});

describe('R-069 een betaalopdracht', () => {
  it('heeft een kenmerk van 32 tekens, zonder streepjes: een bank neemt er hoogstens 35 aan (B-099)', () => {
    expect(betaalkenmerk('0A1B2C3D-0000-4000-8000-00000000000F')).toBe('0a1b2c3d00004000800000000000000f');
    expect(betaalkenmerk(randomUUID())).toMatch(/^[0-9a-f]{32}$/);
  });

  it('is klaargezet tot iemand haar vrijgeeft', () => {
    expect(betaalstandVan({ vrijgegeven: false, pogingen: [], systeemstand: null, afhandeling: null })).toBe(
      'klaargezet',
    );
    expect(betaalstandVan({ vrijgegeven: true, pogingen: [], systeemstand: null, afhandeling: null })).toBe(
      'vrijgegeven',
    );
  });

  it('V-I9 en V-I20: een poging zonder antwoord is onbekend; daarna telt alleen wat het financiële systeem zegt', () => {
    const pogingen = [poging(1, '2027-03-03T10:00:00.000Z', { nietBekend: false })];
    expect(betaalstandVan({ vrijgegeven: true, pogingen, systeemstand: null, afhandeling: null })).toBe('onbekend');
    for (const systeemstand of SYSTEEMSTANDEN) {
      expect(betaalstandVan({ vrijgegeven: true, pogingen, systeemstand, afhandeling: null })).toBe(systeemstand);
      // Na een herstel kan het systeem een opdracht kennen waarvan de poging hier weg is.
      expect(betaalstandVan({ vrijgegeven: true, pogingen: [], systeemstand, afhandeling: null })).toBe(systeemstand);
    }
  });

  it('opnieuw aanbieden mag op zijn vroegst een werkdag na de poging, en alleen als het systeem haar niet kent', () => {
    const vanaf = (tijdstip: string, anders: Partial<Betaalpoging> = {}) =>
      opnieuwVanaf({ pogingen: [poging(1, tijdstip, anders)], systeemstand: null });
    expect(vanaf('2027-03-03T10:00:00.000Z')).toBe('2027-03-04');
    // Vrijdag; en vlak voor middernacht in Londen is het in Nederland al zaterdag.
    expect(vanaf('2027-03-05T10:00:00.000Z')).toBe('2027-03-08');
    expect(vanaf('2027-03-05T23:30:00.000Z')).toBe('2027-03-08');
    // Donderdag voor Pasen: Goede Vrijdag en tweede paasdag tellen niet mee (B-006 art. 3).
    expect(vanaf('2027-03-25T10:00:00.000Z')).toBe('2027-03-30');
    expect(vanaf('2027-03-03T10:00:00.000Z', { nietBekend: false })).toBeNull();
    expect(vanaf('2027-03-03T10:00:00.000Z', { opnieuwBesloten: true })).toBeNull();
    expect(opnieuwVanaf({ pogingen: [], systeemstand: null })).toBeNull();
    expect(opnieuwVanaf({ pogingen: [poging(1, '2027-03-03T10:00:00.000Z')], systeemstand: 'aangenomen' })).toBeNull();
    // Alleen de laatste poging telt.
    const tweede = [
      poging(1, '2027-03-03T10:00:00.000Z', { opnieuwBesloten: true }),
      poging(2, '2027-03-04T10:00:00.000Z', { nietBekend: false }),
    ];
    expect(opnieuwVanaf({ pogingen: tweede, systeemstand: null })).toBeNull();
  });

  it('is betaald binnen zes weken na de bekendmaking, en vraagt een week eerder aandacht (B-007 art. 4:87)', () => {
    const opdracht = (anders: Partial<Betaalopdracht> = {}) =>
      ({
        vrijgegeven: true,
        pogingen: [],
        systeemstand: null,
        afhandeling: null,
        bekendgemaaktOp: kalenderdatum('2027-03-01'),
        ...anders,
      }) as unknown as Betaalopdracht;
    expect(betalenUiterlijk(opdracht())).toBe('2027-04-12');
    expect(isDringend(opdracht(), kalenderdatum('2027-04-04'))).toBe(false);
    expect(isDringend(opdracht(), kalenderdatum('2027-04-05'))).toBe(true);
    expect(isDringend(opdracht({ systeemstand: 'teruggeboekt' }), kalenderdatum('2027-04-05'))).toBe(true);
    expect(isDringend(opdracht({ systeemstand: 'uitgevoerd' }), kalenderdatum('2027-04-05'))).toBe(false);
    expect(betalenUiterlijk(opdracht({ bekendgemaaktOp: null }))).toBeNull();
    expect(isDringend(opdracht({ bekendgemaaktOp: null }), kalenderdatum('2027-04-05'))).toBe(false);
  });

  describe('een ander rekeningnummer', () => {
    const opdracht = (anders: Partial<Betaalopdracht> = {}) => ({
      vrijgegeven: true,
      pogingen: [],
      systeemstand: null,
      weigerreden: null,
      afhandeling: null,
      bekendgemaaktOp: kalenderdatum('2027-03-01'),
      ...anders,
    });
    const een = poging(1, '2027-03-03T10:00:00.000Z', { nietBekend: false });

    it('komt bij de opdracht zolang ze niet is aangeboden, en ook als er nog geen opdracht is', () => {
      expect(rekeningVervolg(undefined)).toBe('wijzigen');
      expect(rekeningVervolg(opdracht({ vrijgegeven: false }))).toBe('wijzigen');
      expect(rekeningVervolg(opdracht())).toBe('wijzigen');
    });

    it('V-I23 en V-I27: vraagt een vervangende opdracht na een teruggave of een weigering om het rekeningnummer', () => {
      expect(rekeningVervolg(opdracht({ pogingen: [een], systeemstand: 'teruggeboekt' }))).toBe('vervangen');
      const geweigerd = { systeemstand: 'geweigerd', weigerreden: 'rekeningnummer' } as const;
      expect(rekeningVervolg(opdracht({ pogingen: [een], ...geweigerd }))).toBe('vervangen');
      expect(rekeningVervolg(opdracht({ ...geweigerd }))).toBe('vervangen');
      const eerste = poging(1, '2027-03-02T10:00:00.000Z', { opnieuwBesloten: true });
      const tweede = poging(2, '2027-03-03T10:00:00.000Z', { nietBekend: false });
      expect(rekeningVervolg(opdracht({ pogingen: [eerste, tweede], ...geweigerd }))).toBe('vervangen');
      expect(rekeningVervolg(opdracht({ pogingen: [een, tweede], ...geweigerd }))).toBeNull();
    });

    it('kan niet als er misschien of zeker is betaald, of als het besluit weg is', () => {
      expect(rekeningVervolg(opdracht({ pogingen: [een] }))).toBeNull();
      for (const systeemstand of ['aangenomen', 'uitgevoerd'] as const) {
        expect(rekeningVervolg(opdracht({ pogingen: [een], systeemstand }))).toBeNull();
      }
      for (const weigerreden of ['kenmerk bekend', 'anders', null] as const) {
        expect(rekeningVervolg(opdracht({ pogingen: [een], systeemstand: 'geweigerd', weigerreden }))).toBeNull();
      }
      expect(rekeningVervolg(opdracht({ systeemstand: 'teruggeboekt', bekendgemaaktOp: null }))).toBeNull();
      expect(rekeningVervolg(opdracht({ bekendgemaaktOp: null }))).toBeNull();
    });
  });

  describe('V-I29: een geweigerde betaling die buiten het systeem is opgelost (F8)', () => {
    const BEKEND = kalenderdatum('2027-03-01');
    const afhandeling = {
      betaaldOp: kalenderdatum('2027-03-05'),
      toelichting: 'Synthetisch',
      tijdstip: '2027-03-08T10:00:00.000Z',
    };
    const opdracht = (anders: Partial<Betaalopdracht> = {}) =>
      ({
        vrijgegeven: true,
        pogingen: [poging(1, '2027-03-03T10:00:00.000Z', { nietBekend: false })],
        systeemstand: 'geweigerd',
        weigerreden: 'anders',
        afhandeling: null,
        bekendgemaaktOp: BEKEND,
        ...anders,
      }) as unknown as Betaalopdracht;

    it('is af te handelen als er geen vervangende opdracht kan komen', () => {
      for (const weigerreden of ['anders', 'kenmerk bekend', null] as const) {
        expect(afTeHandelen(opdracht({ weigerreden }))).toBe(true);
      }
      expect(afTeHandelen(opdracht({ weigerreden: 'rekeningnummer' }))).toBe(false);
      // Van een eerdere poging is de uitkomst nog open: vervangen kan niet, een mens zoekt het uit.
      const pogingen = [1, 2].map((n) => poging(n, '2027-03-03T10:00:00.000Z', { nietBekend: false }));
      expect(afTeHandelen(opdracht({ weigerreden: 'rekeningnummer', pogingen }))).toBe(true);
    });

    it('niet bij een andere stand, niet zonder besluit, en geen tweede keer', () => {
      for (const systeemstand of [null, 'aangenomen', 'uitgevoerd', 'teruggeboekt'] as const) {
        expect(afTeHandelen(opdracht({ systeemstand, weigerreden: null }))).toBe(false);
      }
      expect(afTeHandelen(opdracht({ bekendgemaaktOp: null }))).toBe(false);
      expect(afTeHandelen(opdracht({ afhandeling }))).toBe(false);
    });

    it('is daarna betaald, vraagt geen aandacht meer, en is niet te vervangen', () => {
      expect(betaalstandVan(opdracht({ afhandeling }))).toBe('buiten het systeem betaald');
      expect(isDringend(opdracht(), kalenderdatum('2027-04-05'))).toBe(true);
      expect(isDringend(opdracht({ afhandeling }), kalenderdatum('2027-04-05'))).toBe(false);
      expect(rekeningVervolg(opdracht({ afhandeling }))).toBeNull();
      expect(isBetaald('uitgevoerd')).toBe(true);
      expect(isBetaald('buiten het systeem betaald')).toBe(true);
      for (const stand of ['klaargezet', 'vrijgegeven', 'onbekend', 'aangenomen', 'geweigerd', 'teruggeboekt'] as const)
        expect(isBetaald(stand)).toBe(false);
    });

    it('een gevonden betaling komt er niet voor in de plaats: er is al betaald', () => {
      expect(redenNietKoppelen(opdracht({ weigerreden: 'rekeningnummer' }), 'gelijk')).toBeNull();
      expect(redenNietKoppelen(opdracht({ weigerreden: 'rekeningnummer', afhandeling }), 'gelijk')).toBe(
        'heeft al een betaling',
      );
    });

    it('de dag van betalen ligt niet vóór de bekendmaking en niet na vandaag', () => {
      const vandaag = kalenderdatum('2027-03-08');
      const fout = (dag: string) => betaaldagfout(opdracht(), kalenderdatum(dag), vandaag);
      expect(fout('2027-02-28')).toBe('betaald vóór het besluit');
      expect(fout('2027-03-01')).toBeNull();
      expect(fout('2027-03-08')).toBeNull();
      expect(fout('2027-03-09')).toBe('datum in de toekomst');
    });
  });

  it('geeft wie eraan meewerkte niet vrij', () => {
    expect(redenNietVrijgeven('u-ines', { betrokkenen: ['u-ivo', 'u-ines'] })).toBe('eigen zaak');
    expect(redenNietVrijgeven('u-udo', { betrokkenen: ['u-ivo', 'u-ines'] })).toBeNull();
  });
});
