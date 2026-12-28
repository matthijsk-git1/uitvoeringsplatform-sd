import { describe, expect, it } from 'vitest';
import { type Beoordeling, beoordelingsfout, LEGE_BEOORDELING, uitkomstVan } from './beoordeling.js';

// R-063 De volgorde van de beoordeling (docs/context/inkomen/regels.md).
const ja = { antwoord: 'ja', toelichting: '' } as const;
const nee = { antwoord: 'nee', toelichting: 'Synthetische reden' } as const;
const open = { antwoord: null, toelichting: '' } as const;
const met = (anders: Partial<Beoordeling>): Beoordeling => ({ ...LEGE_BEOORDELING, ...anders });
const ALLES_JA = met({ kosten: ja, noodzaak: ja, omstandigheden: ja });
const COMPLEET = { eigenBijdrageBekend: true, teLaat: false };

describe('de uitkomst van de vragen', () => {
  it('V-I1: drie keer ja en de eigen bijdrage is bekend: rekenen', () => {
    expect(uitkomstVan(ALLES_JA, COMPLEET)).toEqual({ uitkomst: 'rekenen' });
  });

  it.each([
    ['kosten', met({ kosten: nee })],
    ['noodzaak', met({ kosten: ja, noodzaak: nee })],
    ['omstandigheden', met({ kosten: ja, noodzaak: ja, omstandigheden: nee })],
  ] as const)('nee op %s: de beoordeling stopt, met die reden', (vraag, beoordeling) => {
    expect(uitkomstVan(beoordeling, COMPLEET)).toEqual({ uitkomst: 'afwijzen', wegens: vraag });
  });

  it('zolang er iets open is, zegt het systeem wat', () => {
    expect(uitkomstVan(LEGE_BEOORDELING, COMPLEET)).toEqual({ uitkomst: 'onvolledig', ontbreekt: ['kosten'] });
    expect(uitkomstVan(met({ kosten: ja }), COMPLEET)).toEqual({ uitkomst: 'onvolledig', ontbreekt: ['noodzaak'] });
  });

  it('V-I25: zonder besluit van de Raad komt er geen bedrag; weigert de Raad, dan is vraag 1 nee', () => {
    const zonder = { eigenBijdrageBekend: false, teLaat: false };
    expect(uitkomstVan(ALLES_JA, zonder)).toEqual({ uitkomst: 'onvolledig', ontbreekt: ['eigen bijdrage'] });
    expect(uitkomstVan(met({ kosten: nee }), zonder)).toEqual({ uitkomst: 'afwijzen', wegens: 'kosten' });
  });

  it('V-I13: te laat is geen afwijzing: een mens beoordeelt of er een uitzondering nodig is', () => {
    const teLaat = { eigenBijdrageBekend: true, teLaat: true };
    expect(uitkomstVan(ALLES_JA, teLaat)).toEqual({ uitkomst: 'onvolledig', ontbreekt: ['uitzondering'] });
    const uitzondering = { antwoord: 'ja', toelichting: 'Synthetische reden' } as const;
    expect(uitkomstVan({ ...ALLES_JA, uitzondering }, teLaat)).toEqual({ uitkomst: 'rekenen' });
    expect(uitkomstVan({ ...ALLES_JA, uitzondering: nee }, teLaat)).toEqual({
      uitkomst: 'afwijzen',
      wegens: 'uitzondering',
    });
    // Bleek de aanvraag toch op tijd, bijvoorbeeld door een eerdere melding, dan telt dat antwoord niet meer.
    expect(uitkomstVan({ ...ALLES_JA, uitzondering: nee }, COMPLEET)).toEqual({ uitkomst: 'rekenen' });
  });
});

describe('wat niet kan', () => {
  it.each([
    ['leeg opslaan mag', LEGE_BEOORDELING, null],
    ['ja zonder toelichting mag', ALLES_JA, null],
    ['nee zonder toelichting', met({ kosten: { ...nee, toelichting: '  ' } }), 'nee zonder toelichting'],
    ['een uitzondering zonder toelichting', met({ uitzondering: ja }), 'uitzondering zonder toelichting'],
    ['een latere vraag als de eerste nog open is', met({ noodzaak: ja }), 'andere volgorde'],
    ['een latere vraag na een nee', met({ kosten: nee, noodzaak: ja }), 'andere volgorde'],
    ['een te lange toelichting', met({ kosten: { ...ja, toelichting: 'x'.repeat(4001) } }), 'toelichting te lang'],
    ['een toelichting zonder antwoord mag', met({ kosten: { ...open, toelichting: 'Nog navragen' } }), null],
  ] as const)('%s', (_, beoordeling, fout) => {
    expect(beoordelingsfout(beoordeling)).toBe(fout);
  });
});
