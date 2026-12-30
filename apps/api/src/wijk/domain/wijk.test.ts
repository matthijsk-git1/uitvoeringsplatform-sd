import { describe, expect, it } from 'vitest';
import { wijkOfNiets, zoekadres } from './wijk.js';

// R-081. De adressen horen bij de openbare testpersonen van de BRP.

describe('het adres zoals de tabel het kent', () => {
  it.each([
    ['2511CA', '21', '2511CA', 21],
    ['2511 ca', '21a', '2511CA', 21],
    [' 2585AK ', '219B', '2585AK', 219],
    ['1102DS', '550-2', '1102DS', 550],
  ])('%j %j wordt %s %i', (postcode, huisnummer, zoek, nummer) => {
    expect(zoekadres({ postcode, huisnummer })).toEqual({ postcode: zoek, huisnummer: nummer });
  });

  it.each([
    [null, '21'],
    ['2511CA', null],
    ['', '21'],
    ['B-1000', '21'],
    ['0511CA', '21'],
    ['2511CA', 'a21'],
    ['2511CA', '0'],
    ['2511CA', '123456'],
  ])('%j %j is geen adres waarop te zoeken is', (postcode, huisnummer) => {
    expect(zoekadres({ postcode, huisnummer })).toBeUndefined();
  });

  it('geen adres is geen zoekadres', () => {
    expect(zoekadres(null)).toBeUndefined();
  });
});

it('de uitkomst noemt een wijk alleen als die gevonden is', () => {
  expect(wijkOfNiets('051801')).toEqual({ wijkcode: '051801', uitkomst: 'gevonden' });
  expect(wijkOfNiets(undefined)).toEqual({ wijkcode: null, uitkomst: 'adres niet in de tabel' });
});
