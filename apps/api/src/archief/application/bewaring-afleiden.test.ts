import { describe, expect, it } from 'vitest';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Bewaarcategorie } from '../domain/bewaartermijn.js';
import { BewaringAfleiden, type Bewaringopslag, type ZaakVoorBewaring } from './bewaring-afleiden.js';

// R-034 (docs/context/archief/regels.md): de use case leest de zaak en de categorieën van de eigen gemeente en
// leidt af; hij schrijft niets. De cases GC-172 tot en met GC-174 en GC-176 (docs/context/archief/).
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
  toegekendTot: null,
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
  it('GC-172: de categorie 8.1.1 van de gemeente, de laatste wijziging uit de audit en de vroegste dag', async () => {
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

  it('GC-173: opnieuw versturen op 2027-02-22 schuift de laatste wijziging van M-1 op, en de vroegste dag mee', async () => {
    const later: ZaakVoorBewaring = {
      ...M1,
      toegekendTot: null,
      sporen: [
        ...M1.sporen,
        {
          tijdstip: '2027-02-22T14:00:00+01:00',
          handeling: 'opnieuw versturen',
          actortype: 'medewerker',
          objecttype: 'taak',
          doel: 'besluit nemen',
        },
      ],
    };

    const bewaring = await new BewaringAfleiden(
      opslag({ vlietdorp: { 'M-1': later } }, { vlietdorp: [VERSTREKT] }),
    ).vanMelding(VLIETDORP, 'M-1', kalenderdatum('2031-01-01'));

    expect(bewaring).toMatchObject({ laatsteWijziging: '2027-02-22', vroegsteDagVanVernietigen: '2042-02-22' });
    expect(bewaring).not.toMatchObject({ laatsteWijziging: '2027-02-15' });
  });

  it('GC-174: raadplegen, een back-up en een herstel schuiven de dag van M-1 niet op, en er wordt niets geschreven', async () => {
    const bekeken: ZaakVoorBewaring = {
      ...M1,
      toegekendTot: null,
      sporen: [
        ...M1.sporen,
        {
          tijdstip: '2031-06-09T23:00:00+02:00',
          handeling: 'back-up',
          actortype: 'beheer',
          objecttype: 'database',
          doel: 'gegevens veiligstellen',
        },
        {
          tijdstip: '2031-06-10T08:00:00+02:00',
          handeling: 'herstel',
          actortype: 'beheer',
          objecttype: 'database',
          doel: 'gegevens veiligstellen',
        },
        {
          tijdstip: '2035-09-03T10:00:00+02:00',
          handeling: 'raadplegen',
          actortype: 'persoon',
          objecttype: 'melding',
          doel: 'eigen zaak volgen',
        },
      ],
    };
    const o = opslag({ vlietdorp: { 'M-1': bekeken } }, { vlietdorp: [VERSTREKT] });

    const bewaring = await new BewaringAfleiden(o).vanMelding(VLIETDORP, 'M-1', kalenderdatum('2035-09-03'));

    expect(bewaring).toMatchObject({ laatsteWijziging: '2027-02-15', vroegsteDagVanVernietigen: '2042-02-15' });
    // De opslag kan alleen lezen; de auditregels blijven zoals ze waren.
    expect(o.gevraagd).toEqual(['zaak vlietdorp M-1', 'categorieen vlietdorp']);
  });

  it('GC-176: een melding die nog loopt (M-3): `geen categorie`', async () => {
    const lopend: ZaakVoorBewaring = {
      afhandeling: { status: 'in behandeling', bekendgemaaktOp: null },
      toegekendTot: null,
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
