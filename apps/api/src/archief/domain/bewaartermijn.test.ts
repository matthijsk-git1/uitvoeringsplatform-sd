import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import {
  type Bewaarcategorie,
  type Vastleggingsspoor,
  bewaringVanOnderdeel,
  bewaringVanZaak,
  categorieBij,
  GEEN_CATEGORIE,
  isVastlegging,
  laatsteWijziging,
  resultaatVan,
  vroegsteDagVanVernietigen,
} from './bewaartermijn.js';

// R-034 De bewaartermijn van een zaak (docs/context/archief/regels.md). De cases GC-172 tot en met GC-178
// (docs/context/archief/).

const VERSTREKT: Bewaarcategorie = {
  nummer: '8.1.1',
  omschrijving: 'Wmo-voorziening verstrekt',
  bewaartermijnJaren: 15,
  grondslag: 'Wmo 2015 art. 5.3.4',
  resultaat: 'verstrekt',
};
const VLIETDORP = [VERSTREKT];

function spoor(tijdstip: string, handeling: string, anders: Partial<Vastleggingsspoor> = {}): Vastleggingsspoor {
  return { tijdstip, handeling, actortype: 'medewerker', objecttype: 'melding', doel: 'onderzoek', ...anders };
}

/** De zaak van Kees zoals in GC-172: gemeld op 11 januari, de toekenning bekendgemaakt op 15 februari 2027. */
const M1: readonly Vastleggingsspoor[] = [
  spoor('2027-01-11T09:00:00+01:00', 'melden', { actortype: 'persoon' }),
  spoor('2027-01-11T09:00:01+01:00', 'toewijzen', { actortype: 'systeem' }),
  spoor('2027-02-08T10:00:00+01:00', 'aanvragen', { actortype: 'persoon', objecttype: 'aanvraag' }),
  spoor('2027-02-15T11:00:00+01:00', 'vaststellen', { objecttype: 'beschikking' }),
  spoor('2027-02-15T11:00:00+01:00', 'toewijzen', { actortype: 'systeem', objecttype: 'toewijzing' }),
  spoor('2027-02-15T11:00:20+01:00', 'verstrekken aan aanbieder', { actortype: 'systeem', objecttype: 'ketenbericht' }),
  spoor('2027-02-15T11:00:40+01:00', 'retourbericht verwerken', { actortype: 'systeem', objecttype: 'ketenbericht' }),
];
const AFGEROND = { status: 'afgerond', bekendgemaaktOp: kalenderdatum('2027-02-15') };

describe('R-034 de bewaartermijn van een zaak', () => {
  it('een bekendgemaakte toekenning krijgt de categorie, de grondslag en de vroegste dag van vernietigen (GC-172)', () => {
    const bewaring = bewaringVanZaak(AFGEROND, M1, VLIETDORP, kalenderdatum('2027-03-01'));

    expect(bewaring).toEqual({
      categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
      grondslag: 'Wmo 2015 art. 5.3.4',
      bewaartermijnJaren: 15,
      laatsteWijziging: '2027-02-15',
      vroegsteDagVanVernietigen: '2042-02-15',
    });
  });

  it('de dag verschuift niet om het weekend (2042-02-15 is een zaterdag) (GC-172)', () => {
    expect(vroegsteDagVanVernietigen(kalenderdatum('2027-02-15'), 15)).toBe('2042-02-15');
  });

  it('een latere vastlegging schuift de vroegste dag op, ook een van de systeemactor (GC-173)', () => {
    const later = [
      ...M1,
      spoor('2027-02-22T14:00:00+01:00', 'opnieuw versturen', { objecttype: 'taak' }),
      spoor('2027-02-22T14:00:30+01:00', 'verstrekken aan aanbieder', { actortype: 'systeem' }),
    ];

    const bewaring = bewaringVanZaak(AFGEROND, later, VLIETDORP, kalenderdatum('2027-03-01'));

    expect(bewaring).toMatchObject({ laatsteWijziging: '2027-02-22', vroegsteDagVanVernietigen: '2042-02-22' });
  });

  it('een raadpleging, een back-up, een herstel en een weigering schuiven de dag niet op (GC-174)', () => {
    const metBekijken = [
      ...M1,
      spoor('2030-03-04T09:00:00+01:00', 'raadplegen'),
      spoor('2031-06-09T23:00:00+02:00', 'back-up', { actortype: 'beheer', objecttype: 'database' }),
      spoor('2031-06-10T08:00:00+02:00', 'herstel', { actortype: 'beheer', objecttype: 'database' }),
      spoor('2033-01-03T09:00:00+01:00', 'herverdelen geweigerd'),
      spoor('2033-01-03T09:00:01+01:00', 'verslag opslaan bezet'),
      spoor('2035-09-03T10:00:00+02:00', 'raadplegen', { actortype: 'persoon' }),
    ];

    const bewaring = bewaringVanZaak(AFGEROND, metBekijken, VLIETDORP, kalenderdatum('2035-09-03'));

    expect(bewaring).toMatchObject({ laatsteWijziging: '2027-02-15', vroegsteDagVanVernietigen: '2042-02-15' });
  });

  it('is de laatste wijziging 29 februari en heeft het jaar van afloop die dag niet, dan 1 maart (GC-175)', () => {
    expect(vroegsteDagVanVernietigen(kalenderdatum('2028-02-29'), 15)).toBe('2043-03-01');
    // Heeft het jaar van afloop de dag wel, dan blijft het 29 februari.
    expect(vroegsteDagVanVernietigen(kalenderdatum('2028-02-29'), 4)).toBe('2032-02-29');
  });

  it('een melding die nog loopt, heeft geen categorie en geen vroegste dag (GC-176)', () => {
    const lopend = [spoor('2027-01-11T09:00:00+01:00', 'melden'), spoor('2027-02-01T09:00:00+01:00', 'verstrekken')];

    const bewaring = bewaringVanZaak(
      { status: 'in behandeling', bekendgemaaktOp: null },
      lopend,
      VLIETDORP,
      kalenderdatum('2042-06-02'),
    );

    expect(bewaring).toBe(GEEN_CATEGORIE);
    expect(GEEN_CATEGORIE).toBe('geen categorie');
  });

  it('elk onderdeel neemt de categorie, de grondslag en de vroegste dag van de zaak over (GC-177)', () => {
    const zaak = bewaringVanZaak(AFGEROND, M1, VLIETDORP, kalenderdatum('2027-03-01'));

    // Document D-1 is van 2027-01-20; het krijgt de dag van de zaak, niet vijftien jaar na de eigen datum.
    expect(bewaringVanOnderdeel(zaak)).toEqual({
      categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
      grondslag: 'Wmo 2015 art. 5.3.4',
      vroegsteDagVanVernietigen: '2042-02-15',
    });
    expect(bewaringVanOnderdeel(GEEN_CATEGORIE)).toBe(GEEN_CATEGORIE);
  });

  it('GC-178: contactmoment CM-1 zonder melding heeft geen resultaat en dus `geen categorie`: het systeem verzint geen termijn', () => {
    // Een contactmoment is geen zaak: geen afhandeling, geen beschikking, alleen het vastleggen zelf.
    const contactmoment = {
      id: 'CM-1',
      afhandeling: { status: 'geen melding', bekendgemaaktOp: null },
      sporen: [spoor('2027-01-05T10:00:00+01:00', 'contactmoment vastleggen', { objecttype: 'contactmoment' })],
    };

    expect(categorieBij(null, VLIETDORP)).toBeNull();
    expect(
      bewaringVanZaak(contactmoment.afhandeling, contactmoment.sporen, VLIETDORP, kalenderdatum('2043-06-01')),
    ).toBe('geen categorie');
  });
});

describe('R-034 het resultaat en de categorie', () => {
  it('alleen een afgeronde melding met een bekendgemaakte beschikking heeft het resultaat verstrekt', () => {
    const dag = kalenderdatum('2027-02-15');
    const peil = kalenderdatum('2042-06-02');
    expect(resultaatVan({ status: 'afgerond', bekendgemaaktOp: dag }, peil)).toBe('verstrekt');
    expect(resultaatVan({ status: 'afgerond', bekendgemaaktOp: null }, peil)).toBeNull();
    expect(resultaatVan({ status: 'in behandeling', bekendgemaaktOp: dag }, peil)).toBeNull();
    expect(resultaatVan({ status: 'nieuw', bekendgemaaktOp: null }, peil)).toBeNull();
  });

  it('op een peildatum van vóór het bekendmaken heeft een afgeronde zaak nog geen resultaat en geen categorie', () => {
    const dag = kalenderdatum('2027-02-15');
    expect(resultaatVan({ status: 'afgerond', bekendgemaaktOp: dag }, dag)).toBe('verstrekt');
    expect(resultaatVan({ status: 'afgerond', bekendgemaaktOp: dag }, kalenderdatum('2027-02-14'))).toBeNull();
    // Ook vóór de eerste vastlegging: geen fout, maar "geen categorie".
    expect(bewaringVanZaak(AFGEROND, M1, VLIETDORP, kalenderdatum('2027-01-01'))).toBe(GEEN_CATEGORIE);
    expect(bewaringVanZaak(AFGEROND, M1, VLIETDORP, kalenderdatum('2027-02-01'))).toBe(GEEN_CATEGORIE);
  });

  it('een gemeente zonder categorie voor het resultaat: geen categorie (ADR-0040, optie 1A)', () => {
    expect(categorieBij('verstrekt', [])).toBeNull();
    expect(bewaringVanZaak(AFGEROND, M1, [], kalenderdatum('2027-03-01'))).toBe(GEEN_CATEGORIE);
  });

  it('twee categorieën voor hetzelfde resultaat is een fout in de inrichting, geen keuze van het systeem', () => {
    expect(() => categorieBij('verstrekt', [VERSTREKT, { ...VERSTREKT, nummer: '8.1' }])).toThrow(/8\.1\.1.*8\.1/);
  });

  it.each([0, -1, 1.5, Number.NaN])('een bewaartermijn van %s jaar is ongeldig', (jaren) => {
    expect(() => vroegsteDagVanVernietigen(kalenderdatum('2027-02-15'), jaren)).toThrow(/bewaartermijn/);
  });
});

describe('R-034 de laatste wijziging', () => {
  it('is de kalenderdag in Nederlandse tijd, niet in UTC', () => {
    // 23:30 UTC op 14 februari is 00:30 op 15 februari in Nederland.
    expect(laatsteWijziging([spoor('2027-02-14T23:30:00Z', 'vaststellen')], kalenderdatum('2027-03-01'))).toBe(
      '2027-02-15',
    );
  });

  it('telt alleen wat op of voor de peildatum is vastgelegd (ADR-0015)', () => {
    const sporen = [
      spoor('2027-02-15T11:00:00+01:00', 'vaststellen'),
      spoor('2027-02-22T14:00:00+01:00', 'opnieuw versturen'),
    ];

    expect(laatsteWijziging(sporen, kalenderdatum('2027-02-21'))).toBe('2027-02-15');
    expect(laatsteWijziging(sporen, kalenderdatum('2027-02-22'))).toBe('2027-02-22');
  });

  it('een afgeronde zaak zonder één vastlegging in de audit is een fout, geen lege dag', () => {
    expect(() =>
      bewaringVanZaak(
        AFGEROND,
        [spoor('2030-03-04T09:00:00+01:00', 'raadplegen')],
        VLIETDORP,
        kalenderdatum('2031-01-01'),
      ),
    ).toThrow(/geen vastlegging/);
  });

  it.each([
    ['raadplegen', 'medewerker', 'melding', false],
    ['herverdelen geweigerd', 'medewerker', 'melding', false],
    ['verslag opslaan bezet', 'medewerker', 'verslag', false],
    ['back-up', 'beheer', 'database', false],
    ['herstel', 'beheer', 'database', false],
    ['melden', 'inlog', 'melding', true],
    ['retourbericht verwerken', 'systeem', 'ketenbericht', true],
    // Een poging die mislukte (een transportfout, R-033) is wel vastgelegd: er staat een rij bij het bericht.
    ['aanbieden mislukt', 'systeem', 'ketenbericht', true],
  ])('%s door %s op %s: vastlegging %s', (handeling, actortype, objecttype, verwacht) => {
    expect(
      isVastlegging({ tijdstip: '2027-02-15T11:00:00+01:00', handeling, actortype, objecttype, doel: 'onderzoek' }),
    ).toBe(verwacht);
  });

  it('een akkoord of een uitzondering (doel bewaartermijn bewaken) is geen vastlegging bij de zaak (GC-183)', () => {
    const controle = [
      spoor('2042-02-17T09:00:00+01:00', 'akkoord op vernietigen', { doel: 'bewaartermijn bewaken' }),
      spoor('2042-02-17T09:05:00+01:00', 'uitzonderen van vernietigen', { doel: 'bewaartermijn bewaken' }),
    ];

    for (const regel of controle) expect(isVastlegging(regel)).toBe(false);
    // De laatste wijziging blijft 2027-02-15 en de vroegste dag 2042-02-15: het akkoord laat zichzelf niet vervallen.
    expect(bewaringVanZaak(AFGEROND, [...M1, ...controle], VLIETDORP, kalenderdatum('2042-02-18'))).toMatchObject({
      laatsteWijziging: '2027-02-15',
      vroegsteDagVanVernietigen: '2042-02-15',
    });
  });
});
