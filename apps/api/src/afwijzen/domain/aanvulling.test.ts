import { describe, expect, it } from 'vitest';
import { kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import {
  type Aanvulling,
  nietBehandelenOp,
  type Ontvangst,
  STUK_MAX,
  STUKKEN_MAX,
  standVanDeAanvulling,
  stelAanvultekstOp,
  stilstandVan,
  toetsAanvulverzoek,
  toetsOntvangst,
} from './aanvulling.js';

// R-090 van wmo-aanvraag en R-094 van jeugd: om aanvulling vragen (ADR-0055). De dagen zijn die van concept-case V-Z6.
const GEVRAAGD = kalenderdatum('2027-02-10');
const UITERLIJK = kalenderdatum('2027-02-24');
const verzoek = { stukken: ['Een offerte', 'Een foto van de badkamer'], gevraagdOp: GEVRAAGD, uiterlijk: UITERLIJK };
const ontvangen = (stuk: number, dag: string): Ontvangst => ({ stuk, ontvangenOp: kalenderdatum(dag), weg: 'e-mail' });
const met = (...rijen: Ontvangst[]): Aanvulling => ({ verzoek, ontvangen: rijen });
const op = kalenderdatum;

describe('de vraag om aanvulling', () => {
  const toets = (anders: object) =>
    toetsAanvulverzoek({ stukken: ['Een offerte'], uiterlijk: '2027-02-24', ...anders }, GEVRAAGD);

  it('elk stuk in eigen woorden, zonder lege regels, met een laatste dag', () => {
    expect(toets({ stukken: [' Een offerte ', '', '  '] })).toEqual({
      geldig: true,
      verzoek: { stukken: ['Een offerte'], gevraagdOp: GEVRAAGD, uiterlijk: UITERLIJK },
    });
  });

  it.each([
    [{ stukken: [] }, 'geen stuk ingevuld'],
    [{ stukken: undefined }, 'geen stuk ingevuld'],
    [{ stukken: [' ', ''] }, 'geen stuk ingevuld'],
    [{ stukken: ['Een offerte', 'een offerte '] }, 'stuk dubbel'],
    [{ stukken: ['x'.repeat(STUK_MAX + 1)] }, 'stuk te lang'],
    [{ stukken: Array.from({ length: STUKKEN_MAX + 1 }, (_, i) => `Stuk ${i}`) }, 'te veel stukken'],
    [{ uiterlijk: 'morgen' }, 'uiterste dag is geen datum'],
    [{ uiterlijk: '2027-02-10' }, 'uiterste dag niet na vandaag'],
    [{ uiterlijk: '2027-04-08' }, 'uiterste dag te ver weg'],
  ])('%j: %s', (anders, fout) => {
    expect(toets(anders)).toEqual({ geldig: false, fout });
  });

  it('precies acht weken mag', () => {
    expect(toets({ uiterlijk: '2027-04-07' })).toMatchObject({ geldig: true });
  });
});

describe('een stuk dat binnenkwam', () => {
  const toets = (anders: object, aanvulling = met()) =>
    toetsOntvangst({ stuk: 1, dag: '2027-02-19', weg: 'balie', ...anders }, aanvulling, op('2027-03-01'));

  it('de dag van binnenkomen telt, ook als het later wordt vastgelegd of te laat kwam', () => {
    expect(toets({})).toEqual({ geldig: true, ontvangst: { stuk: 1, ontvangenOp: '2027-02-19', weg: 'balie' } });
    expect(toets({ dag: '2027-02-26' })).toMatchObject({ geldig: true });
  });

  it.each([
    [{ stuk: 0 }, 'stuk niet gevraagd'],
    [{ stuk: 3 }, 'stuk niet gevraagd'],
    [{ weg: 'postduif' }, 'onbekende manier van ontvangen'],
    [{ dag: '' }, 'dag van ontvangen is geen datum'],
    [{ dag: '2027-03-02' }, 'dag van ontvangen in de toekomst'],
    [{ dag: '2027-02-09' }, 'dag van ontvangen voor de vraag'],
  ])('%j: %s', (anders, fout) => {
    expect(toets(anders)).toEqual({ geldig: false, fout });
  });

  it('één keer per stuk', () => {
    expect(toets({}, met(ontvangen(1, '2027-02-18')))).toEqual({ geldig: false, fout: 'stuk is er al' });
    expect(toets({ stuk: 2 }, met(ontvangen(1, '2027-02-18')))).toMatchObject({ geldig: true });
  });
});

describe('de stand en de stilstand', () => {
  it('wacht tot en met de laatste dag; daarna is de termijn verstreken', () => {
    expect(standVanDeAanvulling(met(), UITERLIJK).stand).toBe('wacht');
    expect(standVanDeAanvulling(met(), op('2027-02-25')).stand).toBe('termijn verstreken');
    expect(standVanDeAanvulling(met(ontvangen(1, '2027-02-19')), UITERLIJK)).toEqual({
      stand: 'wacht',
      stukken: [
        { stuk: 1, omschrijving: 'Een offerte', ontvangenOp: '2027-02-19', weg: 'e-mail' },
        { stuk: 2, omschrijving: 'Een foto van de badkamer', ontvangenOp: null, weg: null },
      ],
    });
    const alles = met(ontvangen(1, '2027-02-19'), ontvangen(2, '2027-02-26'));
    expect(standVanDeAanvulling(alles, op('2027-02-26')).stand).toBe('compleet');
  });

  it('stil vanaf de dag na de vraag, tot de dag van het laatste stuk of de laatste dag', () => {
    const eersteDag = '2027-02-11';
    expect(stilstandVan(met(), UITERLIJK)).toEqual({ eersteDag, laatsteDag: null });
    expect(stilstandVan(met(), op('2027-02-25'))).toEqual({ eersteDag, laatsteDag: UITERLIJK });
    expect(stilstandVan(met(ontvangen(1, '2027-02-12')), op('2027-02-20'))).toEqual({ eersteDag, laatsteDag: null });
    const opTijd = met(ontvangen(2, '2027-02-19'), ontvangen(1, '2027-02-12'));
    expect(stilstandVan(opTijd, op('2027-03-01'))).toEqual({ eersteDag, laatsteDag: '2027-02-19' });
    const teLaat = met(ontvangen(1, '2027-02-19'), ontvangen(2, '2027-02-26'));
    expect(stilstandVan(teLaat, op('2027-03-01'))).toEqual({ eersteDag, laatsteDag: UITERLIJK });
  });

  it('kwam alles op de dag van de vraag, dan stond er niets stil; en vóór de vraag ook niet', () => {
    expect(stilstandVan(met(ontvangen(1, '2027-02-10'), ontvangen(2, '2027-02-10')), op('2027-02-12'))).toBeNull();
    expect(stilstandVan(met(), op('2027-02-09'))).toBeNull();
  });
});

describe('niet behandelen (B-007 art. 4:5)', () => {
  it('vanaf de dag na de laatste dag, tot en met 28 dagen erna', () => {
    expect(nietBehandelenOp(met(), UITERLIJK)).toBeNull();
    const kan = {
      stukken: ['Een offerte', 'Een foto van de badkamer'],
      gevraagdOp: GEVRAAGD,
      uiterlijk: UITERLIJK,
      bekendTotEnMet: '2027-03-24',
    };
    expect(nietBehandelenOp(met(), op('2027-02-25'))).toEqual(kan);
    expect(nietBehandelenOp(met(), op('2027-03-24'))).toEqual(kan);
    expect(nietBehandelenOp(met(), op('2027-03-25'))).toBeNull();
  });

  it('alleen zolang er iets ontbreekt, ook als het te laat kwam', () => {
    expect(nietBehandelenOp(undefined, op('2027-02-25'))).toBeNull();
    const deel = met(ontvangen(1, '2027-02-26'));
    expect(nietBehandelenOp(deel, op('2027-02-26'))?.stukken).toEqual(['Een foto van de badkamer']);
    const alles = met(ontvangen(1, '2027-02-26'), ontvangen(2, '2027-02-26'));
    expect(nietBehandelenOp(alles, op('2027-02-26'))).toBeNull();
  });
});

it('de tekst: wat er nodig is, tot wanneer, dat de termijn stilstaat en wat er kan gebeuren', () => {
  const tekst = stelAanvultekstOp(verzoek);
  expect(tekst).toMatchObject({ dagtekening: GEVRAAGD, stukken: verzoek.stukken, uiterlijk: UITERLIJK });
  expect(tekst.hoe).toContain('24 februari 2027');
  expect(tekst.termijn).toContain('staat de termijn om te beslissen stil');
  expect(tekst.gevolg).toContain('niet te behandelen');
  expect(plusDagen(UITERLIJK, 28)).toBe('2027-03-24');
});
