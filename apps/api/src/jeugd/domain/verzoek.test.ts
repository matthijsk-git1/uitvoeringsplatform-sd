import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  buitenDezeRonde,
  type GevraagdProduct,
  isSamenhangend,
  retourcodesBij,
  uitersteAntwoorddag,
  type Verzoekbericht,
} from './verzoek.js';

// R-110 tot en met R-112 (docs/context/jeugd/regels.md); concept-cases GC-350 en GC-351.

const dag = kalenderdatum;
const PRODUCT: GevraagdProduct = {
  referentie: 'DB-77',
  categorie: '45',
  code: 'VJ45',
  ingangsdatum: dag('2027-02-15'),
  einddatum: dag('2027-08-14'),
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
  budget: null,
  verwijzer: { type: 'huisarts', naam: null, code: null },
  commentaar: null,
};
const BERICHT: Verzoekbericht = {
  afzender: '00000001',
  ontvanger: '0518',
  identificatie: 'V1',
  dagtekening: '2027-02-03',
  kind: { bsn: '999999011', geboortedatum: '2018-06-01' },
  gezagsdragerBekend: false,
  producten: [PRODUCT],
};
const GOED = { gemeentecode: '0518', kentAfzender: true, identificatieGebruikt: false };

describe('de retourcodes op een verzoek (R-110)', () => {
  it.each([
    ['een goed bericht', BERICHT, GOED, []],
    ['niet in het formaat', null, GOED, ['0001']],
    ['een onbekende afzender', BERICHT, { ...GOED, kentAfzender: false }, ['0001']],
    ['voor een andere gemeente', BERICHT, { ...GOED, gemeentecode: '0796' }, ['0001']],
    ['een gemeente zonder code', BERICHT, { ...GOED, gemeentecode: null }, ['0001']],
    ['een identificatie die al gebruikt is', BERICHT, { ...GOED, identificatieGebruikt: true }, ['9056']],
  ])('%s', (_, verzoek, feiten, codes) => {
    expect(retourcodesBij(BERICHT, verzoek, feiten)).toEqual(codes);
  });

  it.each([
    ['dezelfde referentie (TR383)', { code: 'VJ46' }, false],
    ['hetzelfde product in dezelfde periode (TR386)', { referentie: 'DB-78' }, false],
    ['hetzelfde product erna', { referentie: 'DB-78', ingangsdatum: dag('2027-08-15'), einddatum: null }, true],
    ['hetzelfde product vanaf de laatste dag', { referentie: 'DB-78', ingangsdatum: dag('2027-08-14') }, false],
    ['een ander product', { referentie: 'DB-78', code: 'VJ46' }, true],
  ])('twee producten: %s', (_, tweede, goed) => {
    const verzoek = { ...BERICHT, producten: [PRODUCT, { ...PRODUCT, ...tweede }] };
    expect(isSamenhangend(verzoek)).toBe(goed);
    expect(retourcodesBij(BERICHT, verzoek, GOED)).toEqual(goed ? [] : ['0001']);
  });
});

describe('wat deze ronde niet in het platform kan (R-111)', () => {
  const ontvangst = dag('2027-02-03');
  it.each([
    ['huisarts', '2018-06-01', null],
    ['jeugdarts', '2018-06-01', null],
    ['medisch specialist', '2015-02-04', null],
    ['huisarts', '2015-02-03', 'kind twaalf of ouder'],
    ['gecertificeerde instelling', '2018-06-01', 'andere verwijzer'],
    ['geen verwijzer', '2018-06-01', 'andere verwijzer'],
  ] as const)('%s, geboren op %s: %s', (type, geboren, reden) => {
    expect(buitenDezeRonde(type, dag(geboren), ontvangst)).toBe(reden);
  });
});

describe('de uiterste antwoorddag (R-112)', () => {
  it.each([
    ['woensdag: de woensdag erna (GC-350)', '2027-02-03', '2027-02-10'],
    ['zaterdag: de vrijdag erna', '2027-02-06', '2027-02-12'],
    ['Goede Vrijdag en tweede paasdag tellen niet mee', '2027-03-24', '2027-04-02'],
  ])('ontvangen op %s', (_, ontvangen, uiterst) => {
    expect(uitersteAntwoorddag(dag(ontvangen))).toBe(uiterst);
  });
});
