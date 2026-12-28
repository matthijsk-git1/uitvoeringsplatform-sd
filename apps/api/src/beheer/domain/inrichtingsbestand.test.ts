import { describe, expect, it } from 'vitest';
import {
  fouten,
  type GeldendeVerdeelregel,
  type Inrichtingsbestand,
  KOLOMMEN,
  rijenUit,
  type Rij,
  type Stand,
  TABELLEN,
  vergelijk,
} from './inrichtingsbestand.js';
import { DOMEINEN, type Domein } from '../../autorisatie/domain/doelomschrijving.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { PARAMETERS } from '../../inkomen/domain/parameters.js';
import { VLIETDORP } from '../../inkomen/domain/parameters.testhulp.js';

// R-050: een gemeente inrichten uit een bestand (AUD-050). Alleen verzonnen gemeenten, teams en aanbieders.

/** Het beleid van Vlietdorp zoals het in de database staat, en zoals het in het bestand hoort (R-065 van inkomen). */
const BELEIDSRIJEN = VLIETDORP.filter((r) => PARAMETERS[r.naam].niveau === 'gemeente');
const BELEID = BELEIDSRIJEN.map(({ naam, waarde, geldtVan, geldtTotEnMet, bron }) => ({
  naam,
  waarde,
  geldtVan,
  geldtTotEnMet,
  bron,
}));

const INKOMEN = { team: 'inkomen', functie: 'teammanager Inkomen', mandaatbesluit: 'Mandaatbesluit Inkomen 2027' };

type Categorie = Inrichtingsbestand['bewaarcategorieen'][number];
const categorie = (domein: Categorie['domein'], nummer: string, anders: Partial<Categorie>): Categorie => ({
  domein,
  nummer,
  omschrijving: 'Synthetisch',
  jaren: null,
  weken: null,
  grondslag: 'Selectielijst 2020',
  resultaat: 'verstrekt',
  ...anders,
});
const BESTAND: Inrichtingsbestand = {
  gemeente: 'polderveen',
  teams: [
    { id: 'standaard', naam: 'Team Wmo', domein: 'wmo' },
    { id: 'jeugd', naam: 'Team Jeugd', domein: 'jeugd' },
    { id: 'inkomen', naam: 'Team Inkomen', domein: 'inkomen' },
  ],
  instelling: {
    gemeentecode: '9998',
    toets: 'altijd',
    voorbereiderMagVaststellen: false,
    meldenNamensAnder: true,
    wmo: { team: 'standaard', functie: 'teammanager Wmo', mandaatbesluit: 'Mandaatbesluit 2027' },
    jeugd: { team: 'jeugd', functie: 'teammanager Jeugd', mandaatbesluit: 'Mandaatbesluit Jeugd 2027' },
    inkomen: { ...INKOMEN, beleid: BELEID },
  },
  aanbieders: [{ id: 'aanbieder-een', naam: 'Aanbieder Een', agbCode: '00000011', laatsteDag: null }],
  voorzieningen: [
    {
      id: 'begeleiding',
      naam: 'begeleiding',
      product: { aanbieder: 'aanbieder-een', categorie: '02', code: 'PB01', laatsteDag: null },
    },
  ],
  jeugdproducten: [
    { voorziening: 'jeugdhulp-ambulant', aanbieder: 'aanbieder-een', categorie: '45', code: 'PJ45', laatsteDag: null },
  ],
  bewaarcategorieen: [
    categorie('wmo', '8.1.1', { jaren: 15 }),
    categorie('jeugd', '8.1.2', { jaren: 20 }),
    categorie('inkomen', '8.1', { jaren: 10 }),
    categorie('inkomen', '8.2', { jaren: 5, resultaat: 'afgewezen' }),
    categorie('inkomen', '8.4.1', { weken: 6, resultaat: 'afgebroken' }),
  ],
  verdeelregels: [{ team: 'standaard', soort: 'caseload' }],
};

const VANDAAG = { vandaag: kalenderdatum('2027-02-15'), ookVanDeGemeente: false };
const ondertekening = (domein: Domein, wie: { functie: string; mandaatbesluit: string }) => ({
  domein,
  volgnummer: 1,
  geldtVan: kalenderdatum('2026-12-28'),
  functie: wie.functie,
  mandaatbesluit: wie.mandaatbesluit,
  ingetrokken: false,
});

const LEEG: Stand = {
  rijen: Object.fromEntries(TABELLEN.map((t) => [t, []])) as unknown as Stand['rijen'],
  verdeelregels: [],
  parameters: [],
  ondertekeningen: [],
};
/** De stand nadat dit bestand is uitgevoerd. */
const stand = (bestand = BESTAND, verdeelregels?: readonly GeldendeVerdeelregel[]): Stand => ({
  rijen: rijenUit(bestand),
  verdeelregels: verdeelregels ?? [{ team: 'standaard', versie: 1, soort: 'caseload', wijken: [] }],
  parameters: VLIETDORP,
  ondertekeningen: DOMEINEN.flatMap((domein) => {
    const instelling = bestand.instelling[domein];
    return instelling === null ? [] : [ondertekening(domein, instelling)];
  }),
});
const met = (wijziging: Partial<Inrichtingsbestand>): Inrichtingsbestand => ({ ...BESTAND, ...wijziging });
const eerste = <T>(rijen: readonly T[]): T => {
  const [rij] = rijen;
  if (rij === undefined) throw new Error('geen rij');
  return rij;
};
const zonder = (domein: Categorie['domein']) => BESTAND.bewaarcategorieen.filter((c) => c.domein !== domein);
const kort = (w: { soort: string; tabel: string; object: string }) => `${w.soort} ${w.tabel} ${w.object}`;

describe('het bestand vooraf controleren (R-050, AUD-050)', () => {
  it('een compleet bestand heeft geen fouten, ook zonder jeugd of inkomen', () => {
    expect(fouten(BESTAND)).toEqual([]);
    expect(
      fouten(met({ instelling: { ...BESTAND.instelling, inkomen: null }, bewaarcategorieen: zonder('inkomen') })),
    ).toEqual([]);
    expect(
      fouten(
        met({
          instelling: { ...BESTAND.instelling, jeugd: null },
          jeugdproducten: [],
          bewaarcategorieen: zonder('jeugd'),
        }),
      ),
    ).toEqual([]);
  });

  const team = eerste(BESTAND.teams);
  const aanbieder = eerste(BESTAND.aanbieders);
  const voorziening = eerste(BESTAND.voorzieningen);
  const jeugdproduct = eerste(BESTAND.jeugdproducten);
  it.each<[string, Partial<Inrichtingsbestand>, string]>([
    ['een team twee keer', { teams: [...BESTAND.teams, team] }, 'team standaard staat er twee keer in'],
    [
      'een AGB-code twee keer',
      { aanbieders: [aanbieder, { ...aanbieder, id: 'aanbieder-twee' }] },
      'AGB-code 00000011 staat er twee keer in',
    ],
    [
      'een voorziening twee keer',
      { voorzieningen: [voorziening, voorziening] },
      'voorziening begeleiding staat er twee keer in',
    ],
    [
      'een jeugdproduct twee keer',
      { jeugdproducten: [jeugdproduct, jeugdproduct] },
      'jeugdproduct jeugdhulp-ambulant/aanbieder-een staat er twee keer in',
    ],
    [
      'een onbekende aanbieder',
      { voorzieningen: [{ ...voorziening, product: { ...voorziening.product, aanbieder: 'weg' } }] },
      'voorziening begeleiding: aanbieder weg staat niet bij aanbieders',
    ],
    [
      'een onbekend team',
      { instelling: { ...BESTAND.instelling, wmo: { ...BESTAND.instelling.wmo, team: 'weg' } } },
      'instelling.wmo: team weg staat niet bij teams',
    ],
    [
      'een gemeente met Inkomen zonder volledig beleid',
      { instelling: { ...BESTAND.instelling, inkomen: { ...INKOMEN, beleid: BELEID.slice(1) } } },
      'instelling.inkomen.beleid: vrijgesteld percentage ontbreekt',
    ],
    [
      'een landelijk bedrag in het bestand van een gemeente',
      {
        instelling: {
          ...BESTAND.instelling,
          inkomen: { ...INKOMEN, beleid: [...BELEID, { ...eerste(BELEID), naam: 'drempelbedrag' }] },
        },
      },
      'instelling.inkomen.beleid: drempelbedrag is van niveau landelijk, niet gemeente',
    ],
    [
      'een team van een ander domein bij inkomen',
      { instelling: { ...BESTAND.instelling, inkomen: { ...INKOMEN, team: 'jeugd', beleid: BELEID } } },
      'instelling.inkomen: team jeugd is geen team van inkomen',
    ],
    [
      'een team van het andere domein',
      { instelling: { ...BESTAND.instelling, wmo: { ...BESTAND.instelling.wmo, team: 'jeugd' } } },
      'instelling.wmo: team jeugd is geen team van wmo',
    ],
    [
      'een verdeelregel voor een Jeugdteam',
      { verdeelregels: [{ team: 'jeugd', soort: 'caseload' }] },
      'verdeelregels: team jeugd is geen team van wmo',
    ],
    [
      'twee verdeelregels voor een team',
      {
        verdeelregels: [
          { team: 'standaard', soort: 'caseload' },
          { team: 'standaard', soort: 'geen' },
        ],
      },
      'verdeelregel voor team standaard staat er twee keer in',
    ],
    [
      'een wijk twee keer',
      {
        verdeelregels: [
          {
            team: 'standaard',
            soort: 'wijk',
            wijken: [
              { wijkcode: 'W-1', consulent: 'c-1' },
              { wijkcode: 'W-1', consulent: 'c-2' },
            ],
          },
        ],
      },
      'team standaard: wijk W-1 staat er twee keer in',
    ],
    [
      'geen bewaarcategorie voor de Wmo',
      { bewaarcategorieen: zonder('wmo') },
      'bewaarcategorieen: precies één voor wmo',
    ],
    [
      'twee bewaarcategorieën voor de Wmo',
      { bewaarcategorieen: [...BESTAND.bewaarcategorieen, categorie('wmo', '8.1.3', { jaren: 15 })] },
      'bewaarcategorieen: precies één voor wmo',
    ],
    [
      'geen jeugdproduct',
      { jeugdproducten: [] },
      'jeugdproducten: minstens één, want de gemeente heeft een instelling voor jeugd',
    ],
    [
      'geen bewaarcategorie voor Jeugd',
      { bewaarcategorieen: zonder('jeugd') },
      'bewaarcategorieen: precies één voor jeugd',
    ],
    [
      'geen termijn voor een afgebroken aanvraag bij Inkomen',
      { bewaarcategorieen: BESTAND.bewaarcategorieen.filter((c) => c.resultaat !== 'afgebroken') },
      'bewaarcategorieen: precies één voor inkomen met resultaat afgebroken',
    ],
    [
      'een termijn in jaren en in weken',
      { bewaarcategorieen: [...zonder('wmo'), categorie('wmo', '8.1.1', { jaren: 15, weken: 6 })] },
      'bewaarcategorie 8.1.1: een termijn in jaren of in weken',
    ],
    [
      'geen termijn',
      { bewaarcategorieen: [...zonder('wmo'), categorie('wmo', '8.1.1', {})] },
      'bewaarcategorie 8.1.1: een termijn in jaren of in weken',
    ],
    [
      'een termijn in weken bij de Wmo',
      { bewaarcategorieen: [...zonder('wmo'), categorie('wmo', '8.1.1', { weken: 6 })] },
      "bewaarcategorie 8.1.1: bij wmo alleen 'verstrekt', en in jaren",
    ],
  ])('%s', (_naam, wijziging, fout) => {
    expect(fouten(met(wijziging))).toEqual([fout]);
  });

  it('bewaarcategorieën zonder instelling voor inkomen', () => {
    expect(fouten(met({ instelling: { ...BESTAND.instelling, inkomen: null } }))).toEqual([
      'bewaarcategorieen: deze gemeente heeft geen instelling voor inkomen',
    ]);
  });

  it('jeugdproducten en een bewaarcategorie zonder instelling voor jeugd', () => {
    expect(fouten(met({ instelling: { ...BESTAND.instelling, jeugd: null } }))).toEqual([
      'jeugdproducten: deze gemeente heeft geen instelling voor jeugd',
      'bewaarcategorieen: deze gemeente heeft geen instelling voor jeugd',
    ]);
  });
});

describe('wat er zou veranderen (R-050, AUD-050)', () => {
  it('een lege gemeente krijgt alles, in een volgorde waarin elke verwijzing er al is', () => {
    const verschil = vergelijk(LEEG, BESTAND, VANDAAG);
    expect(verschil.wijzigingen.map(kort)).toEqual([
      'toevoegen team standaard',
      'toevoegen team jeugd',
      'toevoegen team inkomen',
      'toevoegen aanbieder aanbieder-een',
      'toevoegen voorziening begeleiding',
      'toevoegen voorziening_product begeleiding',
      'toevoegen jeugdproduct jeugdhulp-ambulant/aanbieder-een',
      'toevoegen gemeente_instelling gemeente_instelling',
      'toevoegen bewaarcategorie 8.1.1',
      'toevoegen bewaarcategorie 8.1.2',
      'toevoegen bewaarcategorie 8.1',
      'toevoegen bewaarcategorie 8.2',
      'toevoegen bewaarcategorie 8.4.1',
      'toevoegen verdeelregel verdeelregel-standaard/1',
      'toevoegen parameter vrijgesteld percentage/2027-01-01',
      'toevoegen parameter draagkrachtpercentage/2027-01-01',
      'toevoegen parameter draagkrachtperiode/2027-01-01',
      'toevoegen parameter drempelbedrag toepassen/2027-01-01',
      'toevoegen ondertekening wmo',
      'toevoegen ondertekening jeugd',
      'toevoegen ondertekening inkomen',
    ]);
    expect(verschil).toMatchObject({ ongewijzigd: 0, blijft: [], fouten: [] });
  });

  it('de kolommen die de opslag leest, zijn die van het bestand', () => {
    const rijen = rijenUit(BESTAND);
    for (const tabel of TABELLEN) expect(Object.keys(eerste(rijen[tabel])), tabel).toEqual(KOLOMMEN[tabel]);
  });

  it('hetzelfde bestand nog een keer verandert niets', () => {
    expect(vergelijk(stand(), BESTAND, VANDAAG)).toEqual({
      wijzigingen: [],
      ongewijzigd: 21,
      blijft: [],
      vanDeGemeente: [],
      fouten: [],
    });
  });

  // Peildatum 2026-12-28. De naam van aanbieder een wijzigt, aanbieder twee komt erbij, en aanbieder drie staat alleen in de database.
  it('GC-251: het bestand voegt toe en wijzigt, en haalt niets weg', () => {
    const aanbieder = (id: string, naam: string, agbCode: string) => ({ id, naam, agbCode, laatsteDag: null });
    const eerst = met({
      aanbieders: [
        aanbieder('aanbieder-een', 'Aanbieder Een', '00000011'),
        aanbieder('aanbieder-drie', 'Aanbieder Drie', '00000013'),
      ],
    });
    const daarna = met({
      aanbieders: [
        aanbieder('aanbieder-een', 'Aanbieder Een en Partners', '00000011'),
        aanbieder('aanbieder-twee', 'Aanbieder Twee', '00000012'),
      ],
    });
    const verschil = vergelijk(stand(eerst), daarna, VANDAAG);
    expect(verschil.wijzigingen).toEqual([
      {
        soort: 'wijzigen',
        tabel: 'aanbieder',
        object: 'aanbieder-een',
        was: { naam: 'Aanbieder Een' },
        sleutel: { id: 'aanbieder-een' },
        waarden: { naam: 'Aanbieder Een en Partners' },
      },
      {
        soort: 'toevoegen',
        tabel: 'aanbieder',
        object: 'aanbieder-twee',
        was: {},
        sleutel: {},
        waarden: { id: 'aanbieder-twee', naam: 'Aanbieder Twee', agb_code: '00000012', laatste_dag: null },
      },
    ]);
    expect(verschil.blijft).toEqual([{ tabel: 'aanbieder', object: 'aanbieder-drie' }]);
    expect(verschil.fouten).toEqual([]);
  });

  describe('het beleid van Inkomen (R-065 van inkomen, ADR-0048)', () => {
    const metBeleid = (beleid: typeof BELEID) =>
      met({ instelling: { ...BESTAND.instelling, inkomen: { ...INKOMEN, beleid } } });

    it('een ander percentage is een nieuwe rij, nooit een wijziging', () => {
      const [vrijgesteld, ...rest] = BELEID;
      if (vrijgesteld === undefined) throw new Error('geen beleid');
      const verschil = vergelijk(stand(), metBeleid([{ ...vrijgesteld, waarde: 11_000 }, ...rest]), VANDAAG);
      expect(verschil.wijzigingen).toEqual([
        {
          soort: 'toevoegen',
          tabel: 'parameter',
          object: 'vrijgesteld percentage/2027-01-01',
          was: {},
          sleutel: {},
          waarden: {
            naam: 'vrijgesteld percentage',
            niveau: 'gemeente',
            eenheid: 'honderdste procent',
            waarde: 11_000,
            geldt_van: '2027-01-01',
            geldt_tot_en_met: '2027-06-30',
            bron: 'B-076',
          },
        },
      ]);
      expect(verschil.blijft).toEqual([]);
    });

    it('beleid dat niet in het bestand staat, blijft; de landelijke bedragen horen hier niet bij', () => {
      const zonder = met({ instelling: { ...BESTAND.instelling, inkomen: null } });
      const { blijft } = vergelijk(stand(), zonder, VANDAAG);
      expect(blijft.filter((b) => b.tabel === 'parameter')).toEqual(
        BELEID.map((b) => ({ tabel: 'parameter', object: `${b.naam}/2027-01-01` })),
      );
    });

    it('een eigen drempelbedrag boven het landelijke is een fout, en dan verandert er niets (J7)', () => {
      const eigen = (waarde: number) =>
        metBeleid([...BELEID, { ...eerste(BELEID), naam: 'eigen drempelbedrag', waarde }]);
      expect(vergelijk(stand(), eigen(18_100), VANDAAG).fouten).toEqual([]);
      expect(vergelijk(stand(), eigen(18_101), VANDAAG).fouten).toEqual([
        'eigen drempelbedrag vanaf 2027-01-01: hoger dan het landelijke bedrag van die periode',
      ]);
    });
  });

  it('de instelling: alleen wat anders is, met wat er stond', () => {
    const anders = met({ instelling: { ...BESTAND.instelling, toets: 'nooit', gemeentecode: '9997' } });
    expect(vergelijk(stand(), anders, VANDAAG).wijzigingen).toEqual([
      {
        soort: 'wijzigen',
        tabel: 'gemeente_instelling',
        object: 'gemeente_instelling',
        was: { gemeentecode: '9998', toets: 'altijd' },
        sleutel: {},
        waarden: { gemeentecode: '9997', toets: 'nooit' },
      },
    ]);
  });

  it('een andere verdeelregel is een nieuwe versie, met haar wijken (AUD-097); de volgorde van de wijken telt niet', () => {
    const wijken = [
      { wijkcode: 'W-ZUID', consulent: 'c-2' },
      { wijkcode: 'W-NOORD', consulent: 'c-1' },
    ];
    const bestand = met({ verdeelregels: [{ team: 'standaard', soort: 'wijk', wijken }] });
    const nu = (over: Partial<GeldendeVerdeelregel>) => [
      { team: 'standaard', versie: 3, soort: 'wijk', wijken: [...wijken].reverse(), ...over },
    ];
    expect(vergelijk(stand(bestand, nu({})), bestand, VANDAAG).wijzigingen).toEqual([]);
    for (const over of [{ soort: 'caseload', wijken: [] }, { wijken: wijken.slice(1) }]) {
      expect(
        vergelijk(stand(bestand, nu(over)), bestand, VANDAAG).wijzigingen.map((w) => [kort(w), w.waarden]),
      ).toEqual([
        [
          'toevoegen verdeelregel verdeelregel-standaard/4',
          { id: 'verdeelregel-standaard', versie: 4, team: 'standaard', soort: 'wijk' },
        ],
        [
          'toevoegen verdeelregel_wijk verdeelregel-standaard/4/W-ZUID',
          { regel: 'verdeelregel-standaard', versie: 4, wijkcode: 'W-ZUID', consulent: 'c-2' },
        ],
        [
          'toevoegen verdeelregel_wijk verdeelregel-standaard/4/W-NOORD',
          { regel: 'verdeelregel-standaard', versie: 4, wijkcode: 'W-NOORD', consulent: 'c-1' },
        ],
      ]);
    }
  });

  it('stoppen met een verdeelregel: een versie geen, en niets als er al geen regel is', () => {
    const bestand = met({ verdeelregels: [{ team: 'standaard', soort: 'geen' }] });
    expect(vergelijk(stand(), bestand, VANDAAG).wijzigingen.map(kort)).toEqual([
      'toevoegen verdeelregel verdeelregel-standaard/2',
    ]);
    expect(vergelijk(stand(BESTAND, []), bestand, VANDAAG).wijzigingen).toEqual([]);
  });

  it('een geldende verdeelregel die niet in het bestand staat, blijft; een gestopte telt niet', () => {
    const zonder = met({ verdeelregels: [] });
    expect(vergelijk(stand(), zonder, VANDAAG).blijft).toEqual([{ tabel: 'verdeelregel', object: 'team standaard' }]);
    const gestopt = [{ team: 'standaard', versie: 2, soort: 'geen', wijken: [] }];
    expect(vergelijk(stand(BESTAND, gestopt), zonder, VANDAAG).blijft).toEqual([]);
  });

  it('wat nooit verandert of niet weggaat, is een fout: het domein van een team, een AGB-code en een categorie van een ander', () => {
    const oud = stand();
    const rijen = (tabel: 'team' | 'aanbieder' | 'bewaarcategorie', wijziging: Rij): Stand => ({
      ...oud,
      rijen: { ...oud.rijen, [tabel]: oud.rijen[tabel].map((rij, i) => (i === 0 ? { ...rij, ...wijziging } : rij)) },
    });
    expect(vergelijk(rijen('team', { domein: 'jeugd' }), BESTAND, VANDAAG).fouten).toEqual([
      'team standaard is van jeugd; het domein van een team verandert nooit',
    ]);
    expect(vergelijk(rijen('aanbieder', { id: 'aanbieder-oud' }), BESTAND, VANDAAG).fouten).toEqual([
      'aanbieder aanbieder-een: AGB-code 00000011 hoort al bij aanbieder aanbieder-oud',
    ]);
    expect(vergelijk(rijen('bewaarcategorie', { nummer: '8.9' }), BESTAND, VANDAAG).fouten).toEqual([
      'bewaarcategorie 8.1.1: wmo heeft al categorie 8.9, en die gaat niet weg',
    ]);
  });
});

describe('wat de gemeente zelf beheert (R-074, ADR-0052)', () => {
  it('GC-259: het bestand laat de ondertekening staan, vult wat er nog niet is, en meldt het verschil', () => {
    const eigen = ondertekening('wmo', { functie: 'afdelingsmanager Zorg', mandaatbesluit: 'Mandaatbesluit 2027' });
    const nu: Stand = {
      ...stand(),
      ondertekeningen: [eigen, ondertekening('jeugd', BESTAND.instelling.jeugd ?? INKOMEN)],
    };
    const { wijzigingen, vanDeGemeente } = vergelijk(nu, BESTAND, VANDAAG);
    expect(vanDeGemeente).toEqual([
      {
        tabel: 'ondertekening',
        object: 'wmo',
        nu: { functie: 'afdelingsmanager Zorg' },
        bestand: { functie: 'teammanager Wmo' },
      },
    ]);
    expect(wijzigingen.map((w) => [kort(w), w.waarden['functie'], w.waarden['geldt_van']])).toEqual([
      ['toevoegen ondertekening inkomen', 'teammanager Inkomen', '2027-02-15'],
    ]);

    // De vlag `--ook-wat-de-gemeente-beheert`, voor een noodgeval.
    const nood = vergelijk(nu, BESTAND, { ...VANDAAG, ookVanDeGemeente: true });
    expect(nood.vanDeGemeente).toEqual([]);
    expect(nood.wijzigingen.map((w) => [kort(w), w.waarden['functie']])).toEqual([
      ['toevoegen ondertekening wmo', 'teammanager Wmo'],
      ['toevoegen ondertekening inkomen', 'teammanager Inkomen'],
    ]);
  });

  it('wat er vandaag geldt telt, niet wat nog moet ingaan', () => {
    const gepland = {
      ...ondertekening('wmo', { functie: 'afdelingsmanager Zorg', mandaatbesluit: 'Mandaatbesluit 2027' }),
      volgnummer: 2,
      geldtVan: kalenderdatum('2027-03-01'),
    };
    const nu = { ...stand(), ondertekeningen: [...stand().ondertekeningen, gepland] };
    expect(vergelijk(nu, BESTAND, VANDAAG)).toMatchObject({ wijzigingen: [], vanDeGemeente: [], ongewijzigd: 21 });
  });

  it('een domein dat de gemeente niet gebruikt, blijft staan en komt in het verslag', () => {
    const zonderInkomen = met({
      instelling: { ...BESTAND.instelling, inkomen: null },
      bewaarcategorieen: zonder('inkomen'),
    });
    expect(vergelijk(stand(), zonderInkomen, VANDAAG).blijft).toContainEqual({
      tabel: 'ondertekening',
      object: 'inkomen',
    });
  });
});
