import { describe, expect, it } from 'vitest';
import { kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import { GEZAGSANTWOORDEN } from '../../personen/domain/gezag.js';
import { type Bevoegdheidsvraag, toetsBevoegdheid, toetsGezag } from './bevoegdheid.js';
import { leeftijdOp, verjaardag } from '../../kalender/domain/leeftijd.js';

// R-039 (docs/context/jeugd/regels.md), concept-cases V-J3, V-J4, V-J7 en V-J8. Kai is geboren op 2016-05-01.
const KAI = kalenderdatum('2016-05-01');
const vraag = (anders: Partial<Bevoegdheidsvraag>): Bevoegdheidsvraag => ({
  geblokkeerd: false,
  antwoord: 'eenhoofdig ouderlijk gezag',
  ouderHeeftGezag: true,
  inOnderzoek: false,
  geboortedatum: KAI,
  dag: kalenderdatum('2027-02-08'),
  ...anders,
});

describe('toetsBevoegdheid (R-039)', () => {
  it('V-J3, 1: eenhoofdig gezag bij deze ouder is bevoegd', () => {
    expect(toetsBevoegdheid(vraag({}))).toEqual({ regel: 'R-039', uitkomst: 'bevoegd', andereOuderNodig: false });
  });

  it('V-J3, 2: gezamenlijk ouderlijk gezag is bevoegd, en het besluit vraagt een uitkomst over de andere ouder', () => {
    expect(toetsBevoegdheid(vraag({ antwoord: 'gezamenlijk ouderlijk gezag' }))).toEqual({
      regel: 'R-039',
      uitkomst: 'bevoegd',
      andereOuderNodig: true,
    });
  });

  it.each(['gezamenlijk gezag', 'voogdij', 'niet te bepalen', 'tijdelijk geen gezag'] as const)(
    'V-J3, 3 tot en met 6: %s is niet bevoegd in het portaal, ook als de bron deze persoon noemt',
    (antwoord) => {
      expect(toetsBevoegdheid(vraag({ antwoord })).uitkomst).toBe('niet bevoegd');
      expect(toetsBevoegdheid(vraag({ antwoord, ouderHeeftGezag: false })).uitkomst).toBe('niet bevoegd');
    },
  );

  it('V-J3, 7 en V-J7: bij elk antwoord is een ouder die de bron niet noemt, niet bevoegd', () => {
    for (const antwoord of GEZAGSANTWOORDEN) {
      expect(toetsBevoegdheid(vraag({ antwoord, ouderHeeftGezag: false })), antwoord).toEqual({
        regel: 'R-039',
        uitkomst: 'niet bevoegd',
        andereOuderNodig: false,
      });
    }
  });

  it('V-J25: gezag in onderzoek is twijfel: bij elk antwoord niet bevoegd, ook voor een ouder die de bron noemt', () => {
    for (const antwoord of GEZAGSANTWOORDEN) {
      expect(toetsBevoegdheid(vraag({ antwoord, inOnderzoek: true })), antwoord).toEqual({
        regel: 'R-039',
        uitkomst: 'niet bevoegd',
        andereOuderNodig: false,
      });
    }
  });

  it('V-J4: de bron antwoordt niet: niet bevoegd, met de eigen uitkomst; ook als het kind twaalf is', () => {
    expect(toetsBevoegdheid(vraag({ antwoord: 'bron niet bereikbaar' })).uitkomst).toBe('bron niet bereikbaar');
    expect(
      toetsBevoegdheid(vraag({ antwoord: 'bron niet bereikbaar', dag: kalenderdatum('2028-05-01') })).uitkomst,
    ).toBe('bron niet bereikbaar');
  });

  it('V-J6: een blokkade gaat voor elk antwoord van de bron, ook als ze zwijgt', () => {
    for (const antwoord of [...GEZAGSANTWOORDEN, 'bron niet bereikbaar'] as const) {
      expect(toetsBevoegdheid(vraag({ antwoord, geblokkeerd: true })), antwoord).toEqual({
        regel: 'R-039',
        uitkomst: 'niet bevoegd',
        andereOuderNodig: false,
      });
    }
  });

  it('V-J8: op de dag dat het kind twaalf wordt, is het niet ondersteund; de dag ervoor nog wel', () => {
    expect(toetsBevoegdheid(vraag({ dag: kalenderdatum('2028-04-30') })).uitkomst).toBe('bevoegd');
    expect(toetsBevoegdheid(vraag({ dag: kalenderdatum('2028-05-01') })).uitkomst).toBe('niet ondersteund');
  });
});

describe('toetsGezag: de gemeente beslist, verstuurt of wijst toe (R-039, R-043)', () => {
  it('kent geen leeftijdsgrens: het gezag houdt niet op bij twaalf (BW art. 1:245)', () => {
    const twaalf = vraag({ dag: kalenderdatum('2028-05-01') });
    expect(toetsGezag(twaalf).uitkomst).toBe('bevoegd');
    expect(toetsGezag({ ...twaalf, antwoord: 'gezamenlijk ouderlijk gezag' })).toMatchObject({
      uitkomst: 'bevoegd',
      andereOuderNodig: true,
    });
  });

  it('elke andere twijfel houdt ook dan tegen', () => {
    const twaalf = vraag({ dag: kalenderdatum('2028-05-01') });
    for (const anders of [
      { geblokkeerd: true },
      { inOnderzoek: true },
      { ouderHeeftGezag: false },
      { antwoord: 'voogdij' },
    ] as const) {
      expect(toetsGezag({ ...twaalf, ...anders }).uitkomst, JSON.stringify(anders)).toBe('niet bevoegd');
    }
    expect(toetsGezag({ ...twaalf, antwoord: 'bron niet bereikbaar' }).uitkomst).toBe('bron niet bereikbaar');
  });

  it('is onder de twaalf precies gelijk aan de toets in het portaal', () => {
    for (const antwoord of [...GEZAGSANTWOORDEN, 'bron niet bereikbaar'] as const) {
      for (const geblokkeerd of [true, false]) {
        for (const inOnderzoek of [true, false]) {
          for (const ouderHeeftGezag of [true, false]) {
            const v = vraag({ antwoord, geblokkeerd, inOnderzoek, ouderHeeftGezag });
            expect(toetsGezag(v)).toEqual(toetsBevoegdheid(v));
          }
        }
      }
    }
  });
});

describe('leeftijdOp', () => {
  it.each([
    ['2016-05-01', '2027-04-30', 10],
    ['2016-05-01', '2027-05-01', 11],
    ['2016-02-29', '2027-02-28', 10],
    ['2016-02-29', '2027-03-01', 11],
    ['2016-02-29', '2028-02-29', 12],
    ['2027-03-01', '2027-02-28', -1],
  ])('geboren op %s, op %s: %i', (geboren, dag, jaren) => {
    expect(leeftijdOp(kalenderdatum(geboren), kalenderdatum(dag))).toBe(jaren);
  });
});

describe('verjaardag', () => {
  it.each([
    ['2016-05-01', 12, '2028-05-01'],
    ['2016-02-29', 12, '2028-02-29'],
    ['2016-02-29', 11, '2027-03-01'],
  ])('geboren op %s, wordt %i op %s: precies de eerste dag met die leeftijd', (geboren, jaren, dag) => {
    expect(verjaardag(kalenderdatum(geboren), jaren)).toBe(dag);
    expect(leeftijdOp(kalenderdatum(geboren), kalenderdatum(dag))).toBe(jaren);
    expect(leeftijdOp(kalenderdatum(geboren), plusDagen(kalenderdatum(dag), -1))).toBe(jaren - 1);
  });
});
