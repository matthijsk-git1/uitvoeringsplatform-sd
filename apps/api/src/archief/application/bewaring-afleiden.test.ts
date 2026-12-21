import { describe, expect, it } from 'vitest';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import type { Bewaarcategorie } from '../domain/bewaartermijn.js';
import { BewaringAfleiden, type Bewaringopslag, type ZaakVoorBewaring } from './bewaring-afleiden.js';

// R-034 (docs/context/archief/regels.md): de use case leest de zaak en de categorieën van de eigen gemeente en
// leidt af; hij schrijft niets.
const VLIETDORP = 'vlietdorp' as GemeenteId;
const HEUVELSTAD = 'heuvelstad' as GemeenteId;

const VERSTREKT: Bewaarcategorie = {
  nummer: '8.1.1',
  omschrijving: 'Wmo-voorziening verstrekt',
  bewaartermijnJaren: 15,
  grondslag: 'Wmo 2015 art. 5.3.4',
  resultaat: 'verstrekt',
};

const M1: ZaakVoorBewaring = {
  afhandeling: { status: 'afgerond', bekendgemaaktOp: kalenderdatum('2027-02-15') },
  sporen: [
    {
      tijdstip: '2027-01-11T09:00:00+01:00',
      handeling: 'melden',
      actortype: 'persoon',
      objecttype: 'melding',
      doel: 'onderzoek',
    },
    {
      tijdstip: '2027-02-15T11:00:00+01:00',
      handeling: 'vaststellen',
      actortype: 'medewerker',
      objecttype: 'beschikking',
      doel: 'besluit nemen',
    },
    {
      tijdstip: '2030-03-04T09:00:00+01:00',
      handeling: 'raadplegen',
      actortype: 'medewerker',
      objecttype: 'melding',
      doel: 'onderzoek',
    },
  ],
};

function opslag(
  zaken: Record<string, Record<string, ZaakVoorBewaring>>,
  categorieen: Record<string, Bewaarcategorie[]>,
): Bewaringopslag & { gevraagd: string[] } {
  const gevraagd: string[] = [];
  return {
    gevraagd,
    categorieen: async (gemeente) => {
      gevraagd.push(`categorieen ${gemeente}`);
      return categorieen[gemeente] ?? [];
    },
    zaak: async (gemeente, melding) => {
      gevraagd.push(`zaak ${gemeente} ${melding}`);
      return zaken[gemeente]?.[melding];
    },
  };
}

describe('R-034 de bewaring van een zaak afleiden', () => {
  it('V-B1: de categorie van de gemeente, de laatste wijziging uit de audit en de vroegste dag', async () => {
    const bewaring = await new BewaringAfleiden(
      opslag({ vlietdorp: { 'M-1': M1 } }, { vlietdorp: [VERSTREKT] }),
    ).vanMelding(VLIETDORP, 'M-1', kalenderdatum('2031-01-01'));

    expect(bewaring).toEqual({
      categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
      grondslag: 'Wmo 2015 art. 5.3.4',
      bewaartermijnJaren: 15,
      laatsteWijziging: '2027-02-15',
      vroegsteDagVanVernietigen: '2042-02-15',
    });
  });

  it('V-B5: een melding die nog loopt: geen categorie', async () => {
    const lopend: ZaakVoorBewaring = {
      afhandeling: { status: 'in behandeling', bekendgemaaktOp: null },
      sporen: M1.sporen,
    };

    const bewaring = await new BewaringAfleiden(
      opslag({ vlietdorp: { 'M-3': lopend } }, { vlietdorp: [VERSTREKT] }),
    ).vanMelding(VLIETDORP, 'M-3', kalenderdatum('2042-06-02'));

    expect(bewaring).toBe('geen categorie');
  });

  it('een melding die de gemeente niet kent: undefined, en de categorieën worden niet eens gelezen', async () => {
    const o = opslag({ vlietdorp: { 'M-1': M1 } }, { vlietdorp: [VERSTREKT], heuvelstad: [VERSTREKT] });

    expect(await new BewaringAfleiden(o).vanMelding(HEUVELSTAD, 'M-1', kalenderdatum('2031-01-01'))).toBeUndefined();
    expect(o.gevraagd).toEqual(['zaak heuvelstad M-1']);
  });

  it('elke vraag aan de opslag draagt de gemeente; de categorie van een andere gemeente telt niet', async () => {
    const o = opslag({ heuvelstad: { 'M-9': M1 } }, { vlietdorp: [VERSTREKT] });

    expect(await new BewaringAfleiden(o).vanMelding(HEUVELSTAD, 'M-9', kalenderdatum('2031-01-01'))).toBe(
      'geen categorie',
    );
    expect(o.gevraagd).toEqual(['zaak heuvelstad M-9', 'categorieen heuvelstad']);
  });
});
