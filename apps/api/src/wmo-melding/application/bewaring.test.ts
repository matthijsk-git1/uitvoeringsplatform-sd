import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  BEWARING_VELDEN,
  type BewaringVanDeZaak,
  bewaartermijnVoorDeInwoner,
  bewaringBijDeZaak,
  bewaringBijEenDocument,
} from './bewaring.js';

// R-034 (docs/context/archief/regels.md), ADR-0024 P6: per antwoord liggen de velden vast. Een afleiding die meer
// meegeeft, geeft niets daarvan door; de inwoner krijgt geen datum (ST8, GC-179).
const M1: BewaringVanDeZaak = {
  categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
  grondslag: 'Wmo 2015 art. 5.3.4',
  bewaartermijnJaren: 15,
  laatsteWijziging: kalenderdatum('2027-02-15'),
  vroegsteDagVanVernietigen: kalenderdatum('2042-02-15'),
};
/** Een afleiding die per ongeluk meer meegeeft. */
const MET_EXTRA = {
  ...M1,
  actor: 'C-15',
  categorie: { ...M1.categorie, resultaat: 'verstrekt' },
} as BewaringVanDeZaak;

const sleutels = (o: object) => Object.keys(o).sort();
const gesorteerd = (velden: readonly string[]) => [...velden].sort();

describe('R-034 de bewaring in de antwoorden', () => {
  it('bij de zaak de categorie, de grondslag, de laatste wijziging en de vroegste dag (GC-172)', () => {
    expect(bewaringBijDeZaak(M1)).toEqual({
      categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
      grondslag: 'Wmo 2015 art. 5.3.4',
      laatsteWijziging: '2027-02-15',
      vroegsteDagVanVernietigen: '2042-02-15',
    });
  });

  it('bij een document de categorie, de grondslag en de vroegste dag van de zaak (GC-177)', () => {
    expect(bewaringBijEenDocument(M1)).toEqual({
      categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
      grondslag: 'Wmo 2015 art. 5.3.4',
      vroegsteDagVanVernietigen: '2042-02-15',
    });
  });

  it('de inwoner krijgt het criterium, vijftien jaar en de grondslag, zonder datum (GC-179)', () => {
    const voorDeInwoner = bewaartermijnVoorDeInwoner(M1);

    expect(voorDeInwoner).toEqual({ jaren: 15, grondslag: 'Wmo 2015 art. 5.3.4' });
    expect(JSON.stringify(voorDeInwoner)).not.toMatch(/2042-02-15|2027-02-15|8\.1\.1/);
  });

  it.each(['geen categorie', undefined] as const)('GC-176: %s geeft null in elk antwoord', (bewaring) => {
    expect(bewaringBijDeZaak(bewaring)).toBeNull();
    expect(bewaringBijEenDocument(bewaring)).toBeNull();
    expect(bewaartermijnVoorDeInwoner(bewaring)).toBeNull();
  });

  it('alleen de vaste velden, ook genest (ADR-0024 P6)', () => {
    const zaak = bewaringBijDeZaak(MET_EXTRA);
    const document = bewaringBijEenDocument(MET_EXTRA);
    const inwoner = bewaartermijnVoorDeInwoner(MET_EXTRA);

    expect(sleutels(zaak ?? {})).toEqual(gesorteerd(BEWARING_VELDEN.zaak));
    expect(sleutels(zaak?.categorie ?? {})).toEqual(gesorteerd(BEWARING_VELDEN.categorie));
    expect(sleutels(document ?? {})).toEqual(gesorteerd(BEWARING_VELDEN.document));
    expect(sleutels(document?.categorie ?? {})).toEqual(gesorteerd(BEWARING_VELDEN.categorie));
    expect(sleutels(inwoner ?? {})).toEqual(gesorteerd(BEWARING_VELDEN.inwoner));
    expect(BEWARING_VELDEN).toEqual({
      zaak: ['categorie', 'grondslag', 'laatsteWijziging', 'vroegsteDagVanVernietigen'],
      document: ['categorie', 'grondslag', 'vroegsteDagVanVernietigen'],
      inwoner: ['jaren', 'grondslag'],
      categorie: ['nummer', 'omschrijving'],
    });
  });
});
