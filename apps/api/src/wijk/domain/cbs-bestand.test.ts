import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { leesAdressen, leesWijken, zonderNaam } from './cbs-bestand.js';

// R-081, B-108. De vorm is die van het CBS; de codes en namen zijn verzonnen.
const PEILDATUM = kalenderdatum('2026-08-01');
const KOP = 'PC6;Huisnummer;Buurt2026;Wijk2026;Gemeente2026';
const adressen = (...regels: string[]) => leesAdressen([KOP, ...regels], '0518', PEILDATUM);
const wijken = (...regels: string[]) => leesWijken(['\uFEFFWijk2026;wijknaam2026', ...regels], '0518', PEILDATUM);

describe('de adressen', () => {
  it('alleen die van de eigen gemeente, met de wijk en de buurt', async () => {
    expect(
      await adressen(
        '1102DS;550;0363AF01;0363AF;0363\r',
        '2511CA;21;05180101;051801;0518\r',
        '2511CA;49;0518AF02;0518AF;0518',
        '',
      ),
    ).toEqual({
      rijen: [
        { postcode: '2511CA', huisnummer: 21, wijkcode: '051801', buurtcode: '05180101' },
        { postcode: '2511CA', huisnummer: 49, wijkcode: '0518AF', buurtcode: '0518AF02' },
      ],
    });
  });

  it.each([
    ['2511CA;;05180101;051801;0518', 'geen postcode, huisnummer, buurt, wijk en gemeente'],
    ['2511CA;21a;05180101;051801;0518', 'geen postcode, huisnummer, buurt, wijk en gemeente'],
    ['2511CA;21;05180201;051801;0518', 'buurt 05180201, wijk 051801 en gemeente 0518 horen niet bij elkaar'],
    ['2511CA;21;03630101;036301;0518', 'buurt 03630101, wijk 036301 en gemeente 0518 horen niet bij elkaar'],
  ])('%j is een fout, met het nummer van de regel', async (regel, fout) => {
    expect(await adressen('2511CA;49;05180101;051801;0518', regel)).toEqual({ fouten: [`adressen, regel 3: ${fout}`] });
  });

  it('hetzelfde adres twee keer is een fout', async () => {
    const regel = '2511CA;21;05180101;051801;0518';
    expect(await adressen(regel, regel)).toEqual({ fouten: ['adressen, regel 3: 2511CA 21 staat er al'] });
  });

  it('een ander bestand, een ander jaar of niets van deze gemeente', async () => {
    const lees = (...regels: string[]) => leesAdressen(regels, '0518', PEILDATUM);
    expect(await lees('postcode,wijk')).toEqual({
      fouten: ['adressen, regel 1: dit is niet het bestand van het CBS'],
    });
    expect(await lees(KOP.replaceAll('2026', '2025'))).toEqual({
      fouten: ['adressen, regel 1: het bestand is van 2025, de peildatum van 2026'],
    });
    expect(await lees(KOP, '1102DS;550;0363AF01;0363AF;0363')).toEqual({
      fouten: ['adressen: geen enkele regel van deze gemeente'],
    });
    expect(await lees()).toEqual({ fouten: ['adressen: geen enkele regel van deze gemeente'] });
  });

  it('stopt na tien fouten', async () => {
    const uitkomst = await adressen(...Array.from({ length: 30 }, () => 'x;0518'));
    expect('fouten' in uitkomst && uitkomst.fouten).toHaveLength(10);
  });
});

describe('de namen van de wijken', () => {
  it('alleen die van de eigen gemeente, ook na een BOM', async () => {
    expect(await wijken('036300;Elders', '051801;Binnenstad ', '0518AF;Nijlân & De Zwette')).toEqual({
      rijen: [
        { code: '051801', naam: 'Binnenstad' },
        { code: '0518AF', naam: 'Nijlân & De Zwette' },
      ],
    });
  });

  it('zonder naam, of twee keer dezelfde code', async () => {
    expect(await wijken('051801;', '051802;Oost', '051802;West')).toEqual({
      fouten: ['wijken, regel 2: geen wijkcode met een naam', 'wijken, regel 4: wijk 051802 staat er al'],
    });
  });

  it('noemt elke wijk van een adres die in het andere bestand geen naam heeft', () => {
    const adres = (wijkcode: string, huisnummer: number) => ({
      postcode: '2511CA',
      huisnummer,
      wijkcode,
      buurtcode: `${wijkcode}01`,
    });
    expect(
      zonderNaam(
        [adres('051803', 1), adres('051802', 2), adres('051803', 3), adres('051801', 4)],
        [{ code: '051801', naam: 'Binnenstad' }],
      ),
    ).toEqual(['051802', '051803']);
  });
});
