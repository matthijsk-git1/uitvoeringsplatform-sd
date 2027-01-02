import { describe, expect, it } from 'vitest';
import { plekOp } from '../../doorlooptijd/domain/stap.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { BESLUITSTANDEN, eindigdeZonderBesluit } from './besluit.js';
import { JEUGDSTAPPEN, ligtIn, oudsteTaak, type Stapgegevens, type Taakgegevens, WACHT_OP_PER_STAP } from './stap.js';
import { wachtOp } from './wacht-op.js';

// R-084 Waar een aanvraag jeugdhulp ligt en hoelang (docs/context/jeugd/regels.md; ADR-0053).

const d = kalenderdatum;
const PEILDATUM = d('2027-03-31');
const binnen: Stapgegevens = {
  gesloten: false,
  toegewezen: false,
  ontvangenOp: d('2027-02-08'),
  eersteConsulentOp: null,
  zonderConsulentSinds: null,
  besluit: 'geen concept',
  aangebodenOp: null,
  teruggestuurdOp: null,
  vastgesteldOp: null,
  stukkenGevraagdOp: null,
  stilstandTot: null,
  openTaakSinds: null,
  wachtOpAanbiederSinds: null,
};
const toegewezen: Stapgegevens = { ...binnen, toegewezen: true, eersteConsulentOp: d('2027-02-10') };
const aangeboden: Stapgegevens = {
  ...toegewezen,
  besluit: 'wacht op vaststellen',
  aangebodenOp: d('2027-03-08'),
};
const bekend: Stapgegevens = { ...aangeboden, besluit: 'bekendgemaakt', vastgesteldOp: d('2027-03-15') };

const ligt = (zaak: Stapgegevens) => {
  const begin = ligtIn(zaak);
  return begin && Object.values(plekOp(begin, PEILDATUM));
};

describe('ligtIn (R-084)', () => {
  it('GC-296: van binnenkomst tot het antwoord van de aanbieder', () => {
    const ontvangen: Stapgegevens = { ...binnen, ontvangenOp: d('2027-02-08') };
    expect(ligt(ontvangen)).toEqual(['toewijzen', 51]);
    const consulent: Stapgegevens = { ...ontvangen, toegewezen: true, eersteConsulentOp: d('2027-02-10') };
    expect(ligt(consulent)).toEqual(['voorbereiden', 49]);
    const besluit: Stapgegevens = { ...consulent, besluit: 'wacht op vaststellen', aangebodenOp: d('2027-03-08') };
    expect(ligt(besluit)).toEqual(['vaststellen', 23]);
    const post: Stapgegevens = {
      ...besluit,
      besluit: 'vastgesteld, nog te versturen',
      vastgesteldOp: d('2027-03-15'),
    };
    expect(ligt(post)).toEqual(['versturen', 16]);
    const verstuurd: Stapgegevens = { ...post, besluit: 'bekendgemaakt', wachtOpAanbiederSinds: d('2027-03-17') };
    expect(ligt(verstuurd)).toEqual(['antwoord', 14]);
    expect(ligt({ ...verstuurd, wachtOpAanbiederSinds: null })).toBeNull();
  });

  it('GC-297: terugsturen en een ander team beginnen opnieuw, een andere consulent niet, en een taak gaat voor', () => {
    expect(ligt({ ...aangeboden, besluit: 'teruggestuurd', teruggestuurdOp: d('2027-03-11') })).toEqual([
      'voorbereiden',
      20,
    ]);
    // Een concept na de aanbieding: die verviel, en wanneer is niet bekend.
    expect(ligt({ ...aangeboden, besluit: 'concept', aangebodenOp: d('2027-03-08') })).toEqual(['voorbereiden', 23]);
    expect(ligt({ ...toegewezen, toegewezen: false, zonderConsulentSinds: d('2027-03-01') })).toEqual([
      'toewijzen',
      30,
    ]);
    expect(ligt({ ...aangeboden, openTaakSinds: d('2027-03-22') })).toEqual(['taak', 9]);
    expect(ligt({ ...toegewezen, openTaakSinds: d('2027-03-22') })).toEqual(['voorbereiden', 49]);
    expect(ligt({ ...bekend, gesloten: true, openTaakSinds: d('2027-03-29') })).toEqual(['taak', 2]);
    expect(ligt({ ...bekend, gesloten: true })).toBeNull();
  });

  it('een vraag om aanvulling ligt bij de ouder, en daarna begint het voorbereiden opnieuw (R-094)', () => {
    const gevraagd: Stapgegevens = { ...toegewezen, besluit: 'concept', stukkenGevraagdOp: d('2027-03-15') };
    expect(ligt(gevraagd)).toEqual(['stukken', 16]);
    expect(ligt({ ...gevraagd, openTaakSinds: d('2027-03-22') })).toEqual(['taak', 9]);
    expect(ligt({ ...toegewezen, stilstandTot: d('2027-03-24') })).toEqual(['voorbereiden', 7]);
    // Het besluit ligt al bij de besluitvormer.
    expect(ligt({ ...aangeboden, stukkenGevraagdOp: d('2027-03-01') })).toEqual(['vaststellen', 23]);
  });

  it('wisselde ze van team voordat iemand haar had, dan wacht ze vanaf de ontvangst', () => {
    expect(ligt({ ...binnen, zonderConsulentSinds: d('2027-03-01') })).toEqual(['toewijzen', 51]);
  });

  it('een ingetrokken aanvraag ligt nergens meer, behalve met een open taak', () => {
    for (const besluit of ['ingetrokken', 'doorgestuurd', 'gesloten'] as const) {
      expect(ligt({ ...toegewezen, besluit })).toBeNull();
    }
    expect(ligt({ ...toegewezen, besluit: 'ingetrokken', openTaakSinds: d('2027-03-30') })).toEqual(['taak', 1]);
  });

  it('zegt over wie aan zet is hetzelfde als R-041, zolang het besluit niet bekend is', () => {
    for (const besluit of BESLUITSTANDEN.filter((b) => b !== 'bekendgemaakt' && !eindigdeZonderBesluit(b))) {
      for (const openTaak of [false, true]) {
        // Na een terugsturing ligt het bij de consulent: die vraag was al beantwoord of verstreken toen het werd aangeboden.
        for (const wachtOpAanvulling of besluit === 'teruggestuurd' ? [false] : [false, true]) {
          const stukkenGevraagdOp = wachtOpAanvulling ? PEILDATUM : null;
          const openTaakSinds = openTaak ? PEILDATUM : null;
          const plek = ligtIn({ ...aangeboden, besluit, openTaakSinds, stukkenGevraagdOp });
          const wie = wachtOp({ stand: 'in behandeling', openTaak, besluit, wachtOpAanvulling, toewijzing: null });
          expect([besluit, plek && WACHT_OP_PER_STAP[plek.stap]]).toEqual([besluit, wie]);
        }
      }
    }
  });

  it('elke stap heeft iemand die aan zet is', () => {
    expect(Object.keys(WACHT_OP_PER_STAP)).toEqual([...JEUGDSTAPPEN]);
  });
});

describe('oudsteTaak (R-084)', () => {
  const GEEN: Taakgegevens = {
    taken: [],
    uitkomsten: [],
    toetsen: [],
    afgesloten: [],
    twaalfOp: null,
    ontvangenOp: d('2027-02-08'),
    toewijzingstaakOp: null,
    retouren: [],
    retourenGezien: 0,
    bekendgemaakt: false,
  };
  const toets = (tijdstip: string, uitkomst: 'bevoegd' | 'niet bevoegd', handeling = 'mailen' as const) => ({
    handeling,
    antwoord: 'geen gezag' as never,
    uitkomst,
    tijdstip,
  });

  it('zonder taak: null, en de oudste telt', () => {
    expect(oudsteTaak(GEEN)).toBeNull();
    expect(
      oudsteTaak({
        ...GEEN,
        taken: ['andere ouder', 'kind twaalf geworden'],
        uitkomsten: [{ uitkomst: 'bezwaar', tijdstip: '2027-03-20T10:00:00.000Z' }],
        twaalfOp: d('2027-03-12'),
      }),
    ).toBe('2027-03-12');
  });

  it('de andere ouder: vanaf de eerste uitkomst van de laatste reeks', () => {
    expect(
      oudsteTaak({
        ...GEEN,
        taken: ['andere ouder'],
        uitkomsten: [
          { uitkomst: 'niet bereikt', tijdstip: '2027-03-01T10:00:00.000Z' },
          { uitkomst: 'geen bezwaar gebleken', tijdstip: '2027-03-02T10:00:00.000Z' },
          { uitkomst: 'niet bereikt', tijdstip: '2027-03-04T10:00:00.000Z' },
          { uitkomst: 'bezwaar', tijdstip: '2027-03-09T10:00:00.000Z' },
        ],
      }),
    ).toBe('2027-03-04');
  });

  it('de bevoegdheid: vanaf de eerste toets na het afsluiten, op de Nederlandse dag', () => {
    const toetsen = [
      toets('2027-03-01T10:00:00.000Z', 'niet bevoegd'),
      toets('2027-03-05T23:30:00.000Z', 'niet bevoegd'),
      toets('2027-03-08T10:00:00.000Z', 'niet bevoegd'),
    ];
    const zaak: Taakgegevens = { ...GEEN, taken: ['bevoegdheid veranderd'], toetsen };
    expect(oudsteTaak(zaak)).toBe('2027-03-01');
    const afgesloten = [{ taak: 'bevoegdheid veranderd' as const, tijdstip: '2027-03-02T10:00:00.000Z' }];
    expect(oudsteTaak({ ...zaak, afgesloten })).toBe('2027-03-06');
  });

  it('na een verwijzing (R-114): vanaf het antwoord van de bron, de blokkade of de dag van ontvangst', () => {
    const zaak = { ...GEEN, gezagOnzekerOp: '2027-03-05T23:30:00.000Z', geblokkeerdSinds: '2027-03-04T10:00:00.000Z' };
    expect(oudsteTaak({ ...zaak, taken: ['gezag vaststellen'] })).toBe('2027-03-06');
    expect(oudsteTaak({ ...zaak, taken: ['gezag vaststellen', 'blokkade bij een ouder'] })).toBe('2027-03-04');
    expect(oudsteTaak({ ...zaak, taken: ['buiten het platform afhandelen'] })).toBe('2027-02-08');
  });

  it('na het besluit: de andere ouder inlichten, de toewijzing en een antwoord na het sluiten', () => {
    const na: Taakgegevens = { ...GEEN, bekendgemaakt: true };
    const besluit = { ...toets('2027-03-15T10:00:00.000Z', 'bevoegd'), handeling: 'vaststellen' as const };
    expect(oudsteTaak({ ...na, taken: ['bekendmaking aan de andere ouder'], toetsen: [besluit] })).toBe('2027-03-15');
    const toewijzingstaakOp = '2027-03-24T10:00:00.000Z';
    expect(oudsteTaak({ ...na, taken: ['toewijzing: afgekeurd'], toewijzingstaakOp })).toBe('2027-03-24');
    const retouren = ['2027-03-18T10:00:00.000Z', '2027-03-25T10:00:00.000Z', '2027-03-26T10:00:00.000Z'];
    expect(oudsteTaak({ ...na, taken: ['retourbericht na sluiten'], retouren, retourenGezien: 1 })).toBe('2027-03-25');
  });

  it('dat het kind twaalf is, houdt na het besluit niets meer op', () => {
    const zaak: Taakgegevens = { ...GEEN, taken: ['kind twaalf geworden'], twaalfOp: d('2027-03-12') };
    expect(oudsteTaak(zaak)).toBe('2027-03-12');
    expect(oudsteTaak({ ...zaak, bekendgemaakt: true })).toBeNull();
    expect(oudsteTaak({ ...zaak, twaalfOp: d('2027-01-02') })).toBe('2027-02-08');
  });

  it('teruggestuurd, opnieuw aanbieden en versturen zijn geen eigen stap', () => {
    const taken = ['besluit teruggestuurd', 'besluit opnieuw aanbieden', 'besluit versturen'] as const;
    expect(oudsteTaak({ ...GEEN, taken })).toBeNull();
  });
});
