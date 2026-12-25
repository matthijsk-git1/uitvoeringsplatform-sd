import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Verdeelsituatie, kiesConsulent } from './verdelen.js';

const peildatum = kalenderdatum('2026-11-16');
const wijkregel = {
  id: 'VR-V1',
  versie: 1,
  soort: 'wijk',
  wijken: new Map([
    ['W-NOORD', 'C-15'],
    ['W-ZUID', 'C-20'],
  ]),
} as const;
const caseloadregel = { id: 'VR-H1', versie: 1, soort: 'caseload' } as const;

const situatie = (deel: Partial<Verdeelsituatie>): Verdeelsituatie => ({
  peildatum,
  regel: wijkregel,
  wijkcode: null,
  consulenten: ['C-15', 'C-20'],
  afwezigheden: [],
  nooitIngelogd: [],
  meldingenInTeam: [],
  laatsteToewijzing: new Map(),
  ...deel,
});

describe('R-009 verdelen op wijk (C-R01)', () => {
  it('kiest de consulent van de wijk, met regel en versie', () => {
    expect(kiesConsulent(situatie({ wijkcode: 'W-NOORD' }))).toEqual({
      regel: 'R-009',
      verdeelregel: { id: 'VR-V1', versie: 1 },
      uitkomst: { soort: 'consulent', consulent: 'C-15' },
    });
  });

  it('een wijk die de regel niet kent, of geen wijkcode: geen consulent, wijk onbekend (C-R03)', () => {
    const verwacht = { soort: 'geen consulent', reden: 'wijk onbekend' };
    expect(kiesConsulent(situatie({ wijkcode: 'W-OOST' })).uitkomst).toEqual(verwacht);
    expect(kiesConsulent(situatie({ wijkcode: null })).uitkomst).toEqual(verwacht);
  });

  it('de consulent van de wijk is afwezig of geen consulent in het team: niemand beschikbaar', () => {
    const afwezig = situatie({
      wijkcode: 'W-NOORD',
      afwezigheden: [{ medewerker: 'C-15', van: kalenderdatum('2026-11-16'), totEnMet: kalenderdatum('2026-11-20') }],
    });
    expect(kiesConsulent(afwezig).uitkomst).toEqual({ soort: 'geen consulent', reden: 'niemand beschikbaar' });
    expect(kiesConsulent(situatie({ wijkcode: 'W-NOORD', consulenten: ['C-20'] })).uitkomst).toEqual({
      soort: 'geen consulent',
      reden: 'niemand beschikbaar',
    });
  });
});

describe('R-009 verdelen: wie nog nooit inlogde, krijgt niets vanzelf (AUD-018)', () => {
  const niemand = { soort: 'geen consulent', reden: 'niemand beschikbaar' };

  it('op wijk: de consulent van de wijk logde nooit in, dus niemand beschikbaar', () => {
    expect(kiesConsulent(situatie({ wijkcode: 'W-NOORD', nooitIngelogd: ['C-15'] })).uitkomst).toEqual(niemand);
    expect(kiesConsulent(situatie({ wijkcode: 'W-ZUID', nooitIngelogd: ['C-15'] })).uitkomst).toEqual({
      soort: 'consulent',
      consulent: 'C-20',
    });
  });

  it('op caseload: een collega met meer werk gaat voor; blijft er niemand over, dan niemand beschikbaar', () => {
    const druk = { regel: caseloadregel, meldingenInTeam: [{ toegewezenAan: 'C-20', status: 'nieuw' }] } as const;
    expect(kiesConsulent(situatie({ ...druk, nooitIngelogd: ['C-15'] })).uitkomst).toEqual({
      soort: 'consulent',
      consulent: 'C-20',
    });
    expect(kiesConsulent(situatie({ ...druk, nooitIngelogd: ['C-15', 'C-20'] })).uitkomst).toEqual(niemand);
  });
});

describe('R-009 verdelen op caseload (C-R02)', () => {
  const caseload = (deel: Partial<Verdeelsituatie>) => kiesConsulent(situatie({ regel: caseloadregel, ...deel }));

  it('de laagste caseload wint; afgeronde meldingen en andere consulenten tellen niet mee', () => {
    const uitkomst = caseload({
      meldingenInTeam: [
        { toegewezenAan: 'C-15', status: 'nieuw' },
        { toegewezenAan: 'C-15', status: 'in behandeling' },
        { toegewezenAan: 'C-20', status: 'in behandeling' },
        { toegewezenAan: 'C-20', status: 'afgerond' },
        { toegewezenAan: 'C-99', status: 'nieuw' },
        { toegewezenAan: null, status: 'nieuw' },
      ],
    });
    expect(uitkomst).toEqual({
      regel: 'R-009',
      verdeelregel: { id: 'VR-H1', versie: 1 },
      uitkomst: { soort: 'consulent', consulent: 'C-20' },
    });
  });

  it('gelijke stand: wie het langst geen toewijzing kreeg, wint; nooit toegewezen telt als het langst', () => {
    const laatste = (c15: string | null, c20: string | null) =>
      new Map([
        ['C-15', c15],
        ['C-20', c20],
      ]);
    expect(
      caseload({ laatsteToewijzing: laatste('2026-11-12T09:00:00.000Z', '2026-11-09T09:00:00.000Z') }).uitkomst,
    ).toEqual({
      soort: 'consulent',
      consulent: 'C-20',
    });
    expect(caseload({ laatsteToewijzing: laatste('2026-11-12T09:00:00.000Z', null) }).uitkomst).toEqual({
      soort: 'consulent',
      consulent: 'C-20',
    });
  });

  it('daarna het ID als tekst: C-15 vóór C-20, en C-15 vóór C-9', () => {
    expect(caseload({}).uitkomst).toEqual({ soort: 'consulent', consulent: 'C-15' });
    expect(caseload({ consulenten: ['C-9', 'C-15'] }).uitkomst).toEqual({ soort: 'consulent', consulent: 'C-15' });
  });

  it('wie afwezig is op de peildatum, doet niet mee; is niemand er, dan niemand beschikbaar', () => {
    const tot = (medewerker: string, totEnMet: string) => ({
      medewerker,
      van: kalenderdatum('2026-11-16'),
      totEnMet: kalenderdatum(totEnMet),
    });
    expect(caseload({ afwezigheden: [tot('C-15', '2026-11-20')] }).uitkomst).toEqual({
      soort: 'consulent',
      consulent: 'C-20',
    });
    expect(caseload({ afwezigheden: [tot('C-15', '2026-11-20'), tot('C-20', '2026-11-16')] }).uitkomst).toEqual({
      soort: 'geen consulent',
      reden: 'niemand beschikbaar',
    });
    expect(caseload({ afwezigheden: [tot('C-15', '2026-11-15')] }).uitkomst).toEqual({
      soort: 'consulent',
      consulent: 'C-15',
    });
  });
});
