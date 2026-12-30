import { describe, expect, it } from 'vitest';
import { plekOp } from '../../doorlooptijd/domain/stap.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { BESLUITSTANDEN } from './inkomensbesluit.js';
import { INKOMENSSTAPPEN, ligtIn, type Stapgegevens, WACHT_OP_PER_STAP } from './stap.js';
import { wachtOp } from './wacht-op.js';

// R-085 Waar een aanvraag bijzondere bijstand ligt en hoelang (docs/context/inkomen/regels.md; ADR-0053).

const d = kalenderdatum;
const PEILDATUM = d('2027-03-31');
const binnen: Stapgegevens = {
  toegewezen: false,
  ontvangenOp: d('2027-02-08'),
  eersteConsulentOp: null,
  stukkenGevraagdOp: null,
  stilstandTot: null,
  besluit: 'geen concept',
  aangebodenOp: null,
  teruggestuurdOp: null,
  vastgesteldOp: null,
  na: null,
};
const toegewezen: Stapgegevens = { ...binnen, toegewezen: true, eersteConsulentOp: d('2027-02-09') };
const NA = {
  teVersturenSinds: null,
  openTaakSinds: null,
  aangebodenOp: null,
  betalingSinds: null,
  terugvorderingSinds: null,
};
const bekend: Stapgegevens = {
  ...toegewezen,
  besluit: 'bekendgemaakt',
  aangebodenOp: d('2027-03-05'),
  vastgesteldOp: d('2027-03-08'),
  na: NA,
};

const ligt = (zaak: Stapgegevens) => {
  const begin = ligtIn(zaak);
  return begin && Object.values(plekOp(begin, PEILDATUM));
};

describe('ligtIn (R-085)', () => {
  it('V-I37: van binnenkomst tot de betaling, met een vraag om stukken', () => {
    expect(ligt({ ...binnen, ontvangenOp: d('2027-02-08') })).toEqual(['toewijzen', 51]);
    const consulent: Stapgegevens = { ...binnen, toegewezen: true, eersteConsulentOp: d('2027-02-09') };
    expect(ligt(consulent)).toEqual(['voorbereiden', 50]);
    expect(ligt({ ...consulent, stukkenGevraagdOp: d('2027-02-15') })).toEqual(['stukken', 44]);
    const compleet: Stapgegevens = { ...consulent, stilstandTot: d('2027-02-24') };
    expect(ligt(compleet)).toEqual(['voorbereiden', 35]);
    const aangeboden: Stapgegevens = { ...compleet, besluit: 'wacht op vaststellen', aangebodenOp: d('2027-03-05') };
    expect(ligt(aangeboden)).toEqual(['vaststellen', 26]);
    const post: Stapgegevens = {
      ...aangeboden,
      besluit: 'vastgesteld, nog te versturen',
      vastgesteldOp: d('2027-03-08'),
    };
    expect(ligt(post)).toEqual(['versturen', 23]);
    const verstuurd: Stapgegevens = {
      ...post,
      besluit: 'bekendgemaakt',
      na: { ...NA, betalingSinds: d('2027-03-10') },
    };
    expect(ligt(verstuurd)).toEqual(['betalen', 21]);
    expect(ligt({ ...verstuurd, na: NA })).toBeNull();
  });

  it('terugsturen begint opnieuw, en een aanbieding die verviel telt vanaf het aanbieden', () => {
    const terug = {
      besluit: 'teruggestuurd',
      aangebodenOp: d('2027-03-05'),
      teruggestuurdOp: d('2027-03-09'),
    } as const;
    expect(ligt({ ...toegewezen, ...terug })).toEqual(['voorbereiden', 22]);
    expect(ligt({ ...toegewezen, besluit: 'concept', aangebodenOp: d('2027-03-05') })).toEqual(['voorbereiden', 26]);
  });

  it('na het besluit: eerst wat de consulent moet doen, dan het vaststellen, dan de betaling', () => {
    const alles = {
      teVersturenSinds: d('2027-03-30'),
      openTaakSinds: d('2027-03-29'),
      aangebodenOp: d('2027-03-28'),
      betalingSinds: d('2027-03-27'),
      terugvorderingSinds: d('2027-03-26'),
    };
    const rij = [];
    for (const klaar of [null, 'teVersturenSinds', 'openTaakSinds', 'aangebodenOp', 'betalingSinds'] as const) {
      if (klaar !== null) alles[klaar] = null as never;
      rij.push(ligt({ ...bekend, na: { ...alles } }));
    }
    expect(rij).toEqual([
      ['versturen', 1],
      ['taak', 2],
      ['vaststellen', 3],
      ['betalen', 4],
      ['taak', 5],
    ]);
  });

  it('zegt over wie aan zet is hetzelfde als R-072, zolang het besluit niet bekend is', () => {
    for (const besluit of BESLUITSTANDEN.filter((b) => b !== 'bekendgemaakt')) {
      for (const stil of [false, true]) {
        const plek = ligtIn({ ...toegewezen, besluit, stukkenGevraagdOp: stil ? PEILDATUM : null });
        // Vastgesteld gaat voor: dan zijn de stukken niet meer nodig.
        if (stil && besluit === 'vastgesteld, nog te versturen') continue;
        const wie = wachtOp({
          stand: 'in behandeling',
          wachtOpStukken: stil,
          besluit,
          taakOpen: false,
          laterBesluit: null,
          betaling: null,
        });
        expect([besluit, stil, plek && WACHT_OP_PER_STAP[plek.stap]]).toEqual([besluit, stil, wie]);
      }
    }
  });

  it('elke stap heeft iemand die aan zet is', () => {
    expect(Object.keys(WACHT_OP_PER_STAP)).toEqual([...INKOMENSSTAPPEN]);
  });
});
