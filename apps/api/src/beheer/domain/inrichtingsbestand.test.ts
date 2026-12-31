import { describe, expect, it } from 'vitest';
import {
  fouten,
  type GeldendeVerdeelregel,
  type Inrichtingsbestand,
  KOLOMMEN,
  type Product,
  rijenUit,
  type Rij,
  type Stand,
  TABELLEN,
  vergelijk,
} from './inrichtingsbestand.js';
import { DOMEINEN, type Domein } from '../../autorisatie/domain/doelomschrijving.js';
import type { Controlerij } from '../../controle/domain/controle.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { PARAMETERS, parameterVoor } from '../../inkomen/domain/parameters.js';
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
const ARTIKEL = 'Verordening jeugdhulp 2027 (synthetisch), art. 5';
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
    jeugd: {
      team: 'jeugd',
      functie: 'teammanager Jeugd',
      mandaatbesluit: 'Mandaatbesluit Jeugd 2027',
      artikelVerordening: ARTIKEL,
    },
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
  wijkteams: [],
  signaalgrenzen: [],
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
  producten: [],
  verdeelregels: [],
  wijkteams: [],
  signaalgrenzen: [],
  controles: [],
  parameters: [],
  ondertekeningen: [],
};
type Vastlegging = Stand['producten'][number];
const vastlegging = (tabel: Vastlegging['tabel'], object: string, p: Product, anders?: Partial<Vastlegging>) => ({
  tabel,
  object,
  volgnummer: 1,
  aanbieder: p.aanbieder,
  categorie: p.categorie,
  code: p.code,
  geldtVan: null,
  laatsteDag: p.laatsteDag === null ? null : kalenderdatum(p.laatsteDag),
  ingetrokken: false,
  ...anders,
});
const productenUit = (bestand: Inrichtingsbestand): Vastlegging[] => [
  ...bestand.voorzieningen.map((v) => vastlegging('voorziening_product', v.id, v.product)),
  ...bestand.jeugdproducten.map((p) => vastlegging('jeugdproduct', `${p.voorziening}/${p.aanbieder}`, p)),
];
/** Hoe team standaard vandaag verdeelt; zonder ingangsdag, zoals het bestand de eerste regel vastlegt. */
const verdeling = (
  soort: GeldendeVerdeelregel['soort'],
  over: Partial<GeldendeVerdeelregel> = {},
): GeldendeVerdeelregel => ({
  team: 'standaard',
  soort,
  hoogsteVersie: 1,
  metIngangsdag: false,
  ...over,
});
const controlesUit = ({ instelling }: Inrichtingsbestand): Controlerij[] => {
  const geldtVan = kalenderdatum('2026-12-29');
  return [
    { volgnummer: 1, controle: 'toets', geldtVan, aan: instelling.toets === 'altijd' },
    { volgnummer: 2, controle: 'andere-vaststeller', geldtVan, aan: !instelling.voorbereiderMagVaststellen },
    { volgnummer: 3, controle: 'alleen-voor-jezelf', geldtVan, aan: !instelling.meldenNamensAnder },
  ];
};
/** De stand nadat dit bestand is uitgevoerd. */
const stand = (bestand = BESTAND, verdeelregels?: readonly GeldendeVerdeelregel[]): Stand => ({
  rijen: rijenUit(bestand),
  producten: productenUit(bestand),
  verdeelregels: verdeelregels ?? [verdeling('caseload')],
  wijkteams: bestand.wijkteams.map((w, i) => ({
    ...w,
    id: i + 1,
    geldtVan: kalenderdatum('2027-01-04'),
    ingetrokken: false,
  })),
  signaalgrenzen: [],
  controles: controlesUit(bestand),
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
      'een signaalgrens die er twee keer in staat',
      {
        signaalgrenzen: [
          { termijn: 'wmo-onderzoek', dagen: 14 },
          { termijn: 'wmo-onderzoek', dagen: 21 },
        ],
      },
      'signaalgrens wmo-onderzoek staat er twee keer in',
    ],
    [
      'een signaalgrens boven de hoogste',
      { signaalgrenzen: [{ termijn: 'wmo-beslissen', dagen: 11 }] },
      'signaalgrens wmo-beslissen: van 3 tot en met 10 dagen',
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
        wijkteams: [
          { wijkcode: '999801', team: 'standaard' },
          { wijkcode: '999801', team: 'standaard' },
        ],
      },
      'wijk 999801 staat er twee keer in',
    ],
    [
      'een wijk bij een team van een ander domein',
      { wijkteams: [{ wijkcode: '999801', team: 'jeugd' }] },
      'wijkteams: 999801: team jeugd is geen team van wmo',
    ],
    [
      'een wijk van een andere gemeente',
      { wijkteams: [{ wijkcode: '051801', team: 'standaard' }] },
      'wijkteams: wijk 051801 hoort niet bij gemeentecode 9998',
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
      'toevoegen controle toets',
      'toevoegen controle andere-vaststeller',
      'toevoegen controle alleen-voor-jezelf',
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
      ongewijzigd: 24,
      blijft: [],
      vanDeGemeente: [],
      fouten: [],
    });
  });

  // Peildatum 2026-12-28. De gemeentecode wijzigt, aanbieder twee komt erbij, en aanbieder drie staat alleen in de database.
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
        aanbieder('aanbieder-een', 'Aanbieder Een', '00000011'),
        aanbieder('aanbieder-twee', 'Aanbieder Twee', '00000012'),
      ],
      instelling: { ...BESTAND.instelling, gemeentecode: '9997' },
    });
    const verschil = vergelijk(stand(eerst), daarna, VANDAAG);
    expect(verschil.wijzigingen).toEqual([
      {
        soort: 'toevoegen',
        tabel: 'aanbieder',
        object: 'aanbieder-twee',
        was: {},
        sleutel: {},
        waarden: { id: 'aanbieder-twee', naam: 'Aanbieder Twee', agb_code: '00000012', laatste_dag: null },
      },
      {
        soort: 'wijzigen',
        tabel: 'gemeente_instelling',
        object: 'gemeente_instelling',
        was: { gemeentecode: '9998' },
        sleutel: {},
        waarden: { gemeentecode: '9997' },
      },
    ]);
    expect(verschil.blijft).toEqual([{ tabel: 'aanbieder', object: 'aanbieder-drie' }]);
    expect(verschil.fouten).toEqual([]);
  });

  describe('het beleid van Inkomen (R-065 van inkomen, ADR-0048)', () => {
    const metBeleid = (beleid: typeof BELEID) =>
      met({ instelling: { ...BESTAND.instelling, inkomen: { ...INKOMEN, beleid } } });

    it('een ander percentage is een nieuwe rij, nooit een wijziging; alleen in een noodgeval (R-080)', () => {
      const [vrijgesteld, ...rest] = BELEID;
      if (vrijgesteld === undefined) throw new Error('geen beleid');
      const noodgeval = { ...VANDAAG, ookVanDeGemeente: true };
      const verschil = vergelijk(stand(), metBeleid([{ ...vrijgesteld, waarde: 11_000 }, ...rest]), noodgeval);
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

    it('GC-283: het bestand vult het beleid van een nieuwe gemeente, en laat daarna staan wat zij met een voorstel wijzigde', () => {
      const [begin, einde] = [kalenderdatum('2027-01-01'), kalenderdatum('2027-12-31')];
      const beleid = BELEID.map((b) => ({
        ...b,
        waarde: b.naam === 'draagkrachtpercentage' ? 4000 : b.waarde,
        geldtVan: begin,
        geldtTotEnMet: einde,
      }));
      const bestand = metBeleid(beleid);
      const vanBeleid = (nu: Stand, uitgangspunt = VANDAAG) => {
        const { wijzigingen, vanDeGemeente, ongewijzigd } = vergelijk(nu, bestand, uitgangspunt);
        return {
          wijzigingen: wijzigingen.filter((w) => w.tabel === 'parameter').map((w) => w.object),
          vanDeGemeente: vanDeGemeente.filter((a) => a.tabel === 'parameter'),
          ongewijzigd,
        };
      };
      const alles = BELEID.map((b) => `${b.naam}/2027-01-01`);
      expect(vanBeleid(LEEG)).toMatchObject({ wijzigingen: alles, vanDeGemeente: [] });

      const staand = beleid.map((b, i) => ({
        ...b,
        id: String(i),
        vervalt: false,
        geregistreerdOp: new Date('2026-12-20'),
      }));
      const goedgekeurd = {
        ...staand.find((r) => r.naam === 'draagkrachtpercentage')!,
        id: '10',
        waarde: 3000,
        geldtVan: kalenderdatum('2027-03-01'),
        geregistreerdOp: new Date('2027-02-15'),
      };
      const nu = { ...stand(bestand), parameters: [...staand, goedgekeurd] };
      expect(vanBeleid(nu)).toMatchObject({
        wijzigingen: [],
        vanDeGemeente: [
          { object: 'draagkrachtpercentage/2027-01-01', nu: { waarde: 3000 }, bestand: { waarde: 4000 } },
        ],
      });

      const noodgeval = vanBeleid(nu, { ...VANDAAG, ookVanDeGemeente: true });
      expect(noodgeval).toMatchObject({ wijzigingen: ['draagkrachtpercentage/2027-01-01'], vanDeGemeente: [] });
      const hersteld = beleid.map((b) => ({ ...b, id: '11', vervalt: false, geregistreerdOp: new Date('2027-02-16') }));
      const na = parameterVoor([...nu.parameters, ...hersteld], 'draagkrachtpercentage', kalenderdatum('2027-03-01'));
      expect(na?.waarde).toBe(4000);
      expect(einde).toBe('2027-12-31');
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
      const fout = ['eigen drempelbedrag vanaf 2027-01-01: hoger dan het landelijke bedrag van die periode'];
      const nieuweGemeente = { ...stand(), parameters: VLIETDORP.filter((r) => !BELEIDSRIJEN.includes(r)) };
      expect(vergelijk(nieuweGemeente, eigen(18_100), VANDAAG).fouten).toEqual([]);
      expect(vergelijk(nieuweGemeente, eigen(18_101), VANDAAG).fouten).toEqual(fout);

      // Heeft de gemeente al beleid, dan doet dat van het bestand niet mee, en houdt het de rest van de inrichting ook niet tegen (R-080).
      expect(vergelijk(stand(), eigen(18_101), VANDAAG)).toMatchObject({ fouten: [], wijzigingen: [] });
      expect(vergelijk(stand(), eigen(18_101), { ...VANDAAG, ookVanDeGemeente: true }).fouten).toEqual(fout);
    });
  });

  it('de instelling: alleen wat anders is, met wat er stond', () => {
    const anders = met({ instelling: { ...BESTAND.instelling, gemeentecode: '9997' } });
    expect(vergelijk(stand(), anders, VANDAAG).wijzigingen).toEqual([
      {
        soort: 'wijzigen',
        tabel: 'gemeente_instelling',
        object: 'gemeente_instelling',
        was: { gemeentecode: '9998' },
        sleutel: {},
        waarden: { gemeentecode: '9997' },
      },
    ]);
  });

  it('GC-271: het bestand laat staan hoe een team verdeelt, en geeft een team zijn eerste verdeelregel', () => {
    const bestand = met({
      teams: [...BESTAND.teams, { id: 'oost', naam: 'Team Oost', domein: 'wmo' }],
      verdeelregels: [
        { team: 'standaard', soort: 'caseload' },
        { team: 'oost', soort: 'caseload' },
      ],
    });
    const nu = stand(bestand, [verdeling('geen', { hoogsteVersie: 4, metIngangsdag: true })]);

    const { wijzigingen, vanDeGemeente } = vergelijk(nu, bestand, VANDAAG);
    expect(vanDeGemeente).toEqual([
      { tabel: 'verdeelregel', object: 'team standaard', nu: { soort: 'geen' }, bestand: { soort: 'caseload' } },
    ]);
    const eerste = { id: 'verdeelregel-oost', versie: 1, team: 'oost', soort: 'caseload', geldt_van: null };
    expect(wijzigingen.map((w) => w.waarden)).toEqual([eerste]);

    // De vlag `--ook-wat-de-gemeente-beheert`, voor een noodgeval.
    const nood = vergelijk(nu, bestand, { ...VANDAAG, ookVanDeGemeente: true });
    expect(nood.vanDeGemeente).toEqual([]);
    expect(nood.wijzigingen.map((w) => w.waarden)).toEqual([
      { id: 'verdeelregel-standaard', versie: 5, team: 'standaard', soort: 'caseload', geldt_van: '2027-02-15' },
      eerste,
    ]);
  });

  it('GC-289: het bestand laat het team van een wijk staan, en vult alleen een wijk waar nog nooit iets voor is vastgelegd', () => {
    const bestand = met({
      teams: [...BESTAND.teams, { id: 'oost', naam: 'Team Oost', domein: 'wmo' }],
      wijkteams: [
        { wijkcode: '999801', team: 'standaard' },
        { wijkcode: '999802', team: 'standaard' },
      ],
    });
    const gekozen = {
      id: 1,
      wijkcode: '999801',
      geldtVan: kalenderdatum('2027-02-01'),
      team: 'oost',
      ingetrokken: false,
    };
    const nu = { ...stand(bestand), wijkteams: [gekozen] };

    const { wijzigingen, vanDeGemeente } = vergelijk(nu, bestand, VANDAAG);
    expect(vanDeGemeente).toEqual([
      { tabel: 'wijkteam', object: '999801', nu: { team: 'oost' }, bestand: { team: 'standaard' } },
    ]);
    const tweede = { wijkcode: '999802', geldt_van: '2027-02-15', team: 'standaard' };
    expect(wijzigingen.map((w) => w.waarden)).toEqual([tweede]);

    // Ook geen team is een keuze van de gemeente.
    const zonderTeam = { ...nu, wijkteams: [gekozen, { ...gekozen, id: 2, team: null }] };
    expect(vergelijk(zonderTeam, bestand, VANDAAG).vanDeGemeente).toMatchObject([{ nu: { team: null } }]);

    // De vlag `--ook-wat-de-gemeente-beheert`, voor een noodgeval.
    const nood = vergelijk(nu, bestand, { ...VANDAAG, ookVanDeGemeente: true });
    expect(nood.vanDeGemeente).toEqual([]);
    expect(nood.wijzigingen.map((w) => w.waarden)).toEqual([
      { wijkcode: '999801', geldt_van: '2027-02-15', team: 'standaard' },
      tweede,
    ]);

    // Wat niet in het bestand staat, blijft en komt in het verslag.
    const { blijft } = vergelijk(nu, met({ teams: bestand.teams }), VANDAAG);
    expect(blijft).toContainEqual({ tabel: 'wijkteam', object: '999801' });
  });

  it('GC-274: het bestand laat staan wat de gemeente koos, en vult een signaalgrens alleen als er nog geen is', () => {
    const bestand = met({
      signaalgrenzen: [
        { termijn: 'wmo-onderzoek', dagen: 14 },
        { termijn: 'wmo-beslissen', dagen: 7 },
        { termijn: 'jeugd-beslissen', dagen: 14 },
      ],
    });
    const gekozen = {
      volgnummer: 1,
      termijn: 'wmo-onderzoek',
      geldtVan: kalenderdatum('2027-02-01'),
      dagen: 21,
    } as const;
    const nu = { ...stand(bestand), signaalgrenzen: [gekozen] };

    const { wijzigingen, vanDeGemeente } = vergelijk(nu, bestand, VANDAAG);
    expect(vanDeGemeente.map((a) => [a.object, String(a.nu['dagen']), String(a.bestand['dagen'])])).toEqual([
      ['wmo-onderzoek', '21', '14'],
    ]);
    const beslissen = { termijn: 'wmo-beslissen', geldt_van: '2027-02-15', dagen: 7 };
    expect(wijzigingen.map((w) => w.waarden)).toEqual([beslissen]);

    // De vlag `--ook-wat-de-gemeente-beheert`, voor een noodgeval.
    const nood = vergelijk(nu, bestand, { ...VANDAAG, ookVanDeGemeente: true });
    expect(nood.vanDeGemeente).toEqual([]);
    expect(nood.wijzigingen.map((w) => w.waarden)).toEqual([
      { termijn: 'wmo-onderzoek', geldt_van: '2027-02-15', dagen: 14 },
      beslissen,
    ]);
  });

  it('GC-277: een nieuwe gemeente krijgt elke controle uit het bestand; daarna laat het bestand staan wat er geldt', () => {
    const bestand = met({ instelling: { ...BESTAND.instelling, toets: 'nooit', meldenNamensAnder: false } });
    const controles = (nu: Stand, uitgangspunt = VANDAAG) => {
      const { wijzigingen, vanDeGemeente } = vergelijk(nu, bestand, uitgangspunt);
      return {
        wijzigingen: wijzigingen.filter((w) => w.tabel === 'controle').map((w) => w.waarden),
        vanDeGemeente: vanDeGemeente.map((a) => [a.object, String(a.nu['aan']), String(a.bestand['aan'])]),
      };
    };
    const uit = { controle: 'toets', geldt_van: '2027-02-15', aan: false };
    expect(controles(LEEG)).toEqual({
      wijzigingen: [
        uit,
        { controle: 'andere-vaststeller', geldt_van: '2027-02-15', aan: true },
        { controle: 'alleen-voor-jezelf', geldt_van: '2027-02-15', aan: true },
      ],
      vanDeGemeente: [],
    });

    const aangezet = {
      volgnummer: 4,
      controle: 'toets',
      geldtVan: kalenderdatum('2027-02-01'),
      aan: true,
    } as const;
    const nu = { ...stand(bestand), controles: [...controlesUit(bestand), aangezet] };
    expect(controles(nu)).toEqual({ wijzigingen: [], vanDeGemeente: [['toets', 'true', 'false']] });
    // De vlag `--ook-wat-de-gemeente-beheert`, voor een noodgeval.
    expect(controles(nu, { ...VANDAAG, ookVanDeGemeente: true })).toEqual({ wijzigingen: [uit], vanDeGemeente: [] });
  });

  it('een signaalgrens die niet in het bestand staat, blijft; wat al geldt of nog moet ingaan, telt als ingesteld', () => {
    const rij = (volgnummer: number, dag: string, dagen: number | null) =>
      ({ volgnummer, termijn: 'wmo-onderzoek', geldtVan: kalenderdatum(dag), dagen }) as const;
    const gepland = { ...stand(), signaalgrenzen: [rij(1, '2027-03-01', 21)] };
    const verschil = (dagen: number) =>
      vergelijk(gepland, met({ signaalgrenzen: [{ termijn: 'wmo-onderzoek', dagen }] }), VANDAAG);
    expect(vergelijk(gepland, BESTAND, VANDAAG).blijft).toContainEqual({
      tabel: 'signaalgrens',
      object: 'wmo-onderzoek',
    });
    expect([verschil(14).wijzigingen, verschil(14).vanDeGemeente]).toEqual([[], []]);
    expect([verschil(20).wijzigingen, verschil(20).vanDeGemeente.length]).toEqual([[], 1]);
  });

  it('stoppen met verdelen kiest de gemeente zelf; staat er in het bestand geen en is er geen regel, dan is dat gelijk', () => {
    const bestand = met({ verdeelregels: [{ team: 'standaard', soort: 'geen' }] });
    const { wijzigingen, vanDeGemeente } = vergelijk(stand(), bestand, VANDAAG);
    expect([wijzigingen, vanDeGemeente.map((a) => [a.nu, a.bestand])]).toEqual([
      [],
      [[{ soort: 'caseload' }, { soort: 'geen' }]],
    ]);
    expect(vergelijk(stand(BESTAND, []), bestand, VANDAAG)).toMatchObject({ wijzigingen: [], vanDeGemeente: [] });
  });

  it('een geldende verdeelregel die niet in het bestand staat, blijft; een gestopte telt niet', () => {
    const zonder = met({ verdeelregels: [] });
    expect(vergelijk(stand(), zonder, VANDAAG).blijft).toEqual([{ tabel: 'verdeelregel', object: 'team standaard' }]);
    expect(vergelijk(stand(BESTAND, [verdeling('geen')]), zonder, VANDAAG).blijft).toEqual([]);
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

  describe('het aanbod, de naam van een team en het team voor nieuwe zaken (R-075, R-023)', () => {
    const begeleiding = eerste(BESTAND.voorzieningen);
    const vandaag = (rij: Partial<Vastlegging>) =>
      vastlegging('voorziening_product', 'begeleiding', begeleiding.product, { volgnummer: 2, ...rij });
    const nood = { ...VANDAAG, ookVanDeGemeente: true };

    it('GC-265: het bestand laat staan wat de gemeente zelf instelde, en vult wat er nog niet is', () => {
      const bestand = met({
        teams: BESTAND.teams.map((t) => (t.id === 'standaard' ? { ...t, naam: 'Team Wmo Polderveen' } : t)),
        voorzieningen: [begeleiding, { ...begeleiding, id: 'dagbesteding', naam: 'dagbesteding' }],
      });
      const eerder = stand(met({ teams: bestand.teams }));
      const anders = (tabel: 'team' | 'gemeente_instelling', wijziging: Rij) =>
        eerder.rijen[tabel].map((rij, i) => (i === 0 ? { ...rij, ...wijziging } : rij));
      const nu: Stand = {
        ...eerder,
        rijen: {
          ...eerder.rijen,
          team: [...anders('team', { naam: 'Team Zorg' }), { id: 'wijkteam', naam: 'Wijkteam', domein: 'wmo' }],
          gemeente_instelling: anders('gemeente_instelling', { wmo_team: 'wijkteam' }),
        },
        producten: [...eerder.producten, vandaag({ code: 'PB02', geldtVan: VANDAAG.vandaag })],
      };

      const { wijzigingen, vanDeGemeente } = vergelijk(nu, bestand, VANDAAG);
      expect(vanDeGemeente).toEqual([
        {
          tabel: 'team',
          object: 'standaard',
          nu: { naam: 'Team Zorg' },
          bestand: { naam: 'Team Wmo Polderveen' },
        },
        { tabel: 'voorziening_product', object: 'begeleiding', nu: { code: 'PB02' }, bestand: { code: 'PB01' } },
        {
          tabel: 'gemeente_instelling',
          object: 'gemeente_instelling',
          nu: { wmo_team: 'wijkteam' },
          bestand: { wmo_team: 'standaard' },
        },
      ]);
      expect(wijzigingen.map((w) => [kort(w), w.waarden['geldt_van']])).toEqual([
        ['toevoegen voorziening dagbesteding', undefined],
        ['toevoegen voorziening_product dagbesteding', null],
      ]);

      const met_vlag = vergelijk(nu, bestand, nood);
      expect(met_vlag.vanDeGemeente).toEqual([]);
      expect(met_vlag.wijzigingen.map((w) => [kort(w), w.waarden])).toEqual([
        ['wijzigen team standaard', { naam: 'Team Wmo Polderveen' }],
        ['toevoegen voorziening dagbesteding', { id: 'dagbesteding', naam: 'dagbesteding' }],
        [
          'toevoegen voorziening_product begeleiding',
          {
            voorziening: 'begeleiding',
            aanbieder: 'aanbieder-een',
            categorie: '02',
            code: 'PB01',
            geldt_van: '2027-02-15',
            laatste_dag: null,
          },
        ],
        ['toevoegen voorziening_product dagbesteding', expect.objectContaining({ code: 'PB01', geldt_van: null })],
        ['wijzigen gemeente_instelling gemeente_instelling', { wmo_team: 'standaard' }],
      ]);
    });

    it('een aanbieder en een voorziening: de naam en de laatste dag blijven staan, een verkeerde AGB-code verbetert het bestand', () => {
      const basis = stand();
      const nu: Stand = {
        ...basis,
        rijen: {
          ...basis.rijen,
          aanbieder: [{ id: 'aanbieder-een', naam: 'Zorg Een', agb_code: '00000019', laatste_dag: '2027-06-30' }],
          voorziening: [{ id: 'begeleiding', naam: 'hulp thuis' }],
        },
      };
      const { wijzigingen, vanDeGemeente } = vergelijk(nu, BESTAND, VANDAAG);
      expect(wijzigingen.map((w) => [kort(w), w.waarden])).toEqual([
        ['wijzigen aanbieder aanbieder-een', { agb_code: '00000011' }],
      ]);
      expect(vanDeGemeente).toEqual([
        {
          tabel: 'aanbieder',
          object: 'aanbieder-een',
          nu: { naam: 'Zorg Een', laatste_dag: '2027-06-30' },
          bestand: { naam: 'Aanbieder Een', laatste_dag: null },
        },
        {
          tabel: 'voorziening',
          object: 'begeleiding',
          nu: { naam: 'hulp thuis' },
          bestand: { naam: 'begeleiding' },
        },
      ]);
    });

    it('een nieuwe gemeente heeft nog niets ingesteld: dan krijgt ook het standaardteam zijn naam', () => {
      const nieuw: Stand = {
        ...LEEG,
        rijen: { ...LEEG.rijen, team: [{ id: 'standaard', naam: 'Standaardteam', domein: 'wmo' }] },
      };
      const { wijzigingen, vanDeGemeente } = vergelijk(nieuw, BESTAND, VANDAAG);
      expect(vanDeGemeente).toEqual([]);
      expect(eerste(wijzigingen)).toMatchObject({
        soort: 'wijzigen',
        object: 'standaard',
        waarden: { naam: 'Team Wmo' },
      });
    });

    it('Jeugd of Inkomen aanzetten of uitzetten hoort niet bij wat de gemeente zelf beheert', () => {
      const zonderJeugd = met({ instelling: { ...BESTAND.instelling, jeugd: null }, jeugdproducten: [] });
      expect(
        vergelijk(stand(zonderJeugd), BESTAND, VANDAAG).wijzigingen.map((w) => [kort(w), w.waarden]),
      ).toContainEqual([
        'wijzigen gemeente_instelling gemeente_instelling',
        { jeugdteam: 'jeugd', jeugd_verordening_artikel: ARTIKEL },
      ]);
      expect(vergelijk(stand(), zonderJeugd, VANDAAG).wijzigingen.map((w) => w.waarden)).toEqual([{ jeugdteam: null }]);
    });

    it('het artikel uit de verordening van Jeugd komt uit het bestand; zegt het bestand er niets over, dan blijft het staan (R-093)', () => {
      const metArtikel = (artikelVerordening: string | null) =>
        met({
          instelling: {
            ...BESTAND.instelling,
            jeugd: {
              team: 'jeugd',
              functie: 'teammanager Jeugd',
              mandaatbesluit: 'Mandaatbesluit Jeugd 2027',
              artikelVerordening,
            },
          },
        });
      const waarden = (bestand: Inrichtingsbestand) =>
        vergelijk(stand(), bestand, VANDAAG).wijzigingen.map((w) => w.waarden);
      expect(waarden(metArtikel('Verordening jeugdhulp 2028 (synthetisch), art. 6'))).toEqual([
        { jeugd_verordening_artikel: 'Verordening jeugdhulp 2028 (synthetisch), art. 6' },
      ]);
      expect(waarden(metArtikel(null))).toEqual([]);
    });

    it('een product telt zoals het vandaag geldt; wat nog moet ingaan of is ingetrokken niet', () => {
      const later = { geldtVan: kalenderdatum('2027-03-01'), code: 'PB09' };
      const met_plan = { ...stand(), producten: [...stand().producten, vandaag(later)] };
      expect(vergelijk(met_plan, BESTAND, VANDAAG)).toMatchObject({ wijzigingen: [], vanDeGemeente: [], blijft: [] });
      // De voorziening is van de gemeente, en haar product gaat pas later in: vandaag geldt er niets.
      const alleen_later = {
        ...stand(),
        producten: stand().producten.map((p) => (p.object === 'begeleiding' ? { ...p, ...later } : p)),
      };
      expect(vergelijk(alleen_later, BESTAND, VANDAAG).vanDeGemeente).toEqual([
        {
          tabel: 'voorziening_product',
          object: 'begeleiding',
          nu: { aanbieder: null, categorie: null, code: null },
          bestand: { aanbieder: 'aanbieder-een', categorie: '02', code: 'PB01' },
        },
      ]);
    });

    it('een product dat niet in het bestand staat, blijft één keer in het verslag, ook na drie wijzigingen', () => {
      const eigen = [1, 2, 3].map((volgnummer) =>
        vastlegging('voorziening_product', 'voorziening-eigen', begeleiding.product, { volgnummer }),
      );
      expect(vergelijk({ ...stand(), producten: [...stand().producten, ...eigen] }, BESTAND, VANDAAG).blijft).toEqual([
        { tabel: 'voorziening_product', object: 'voorziening-eigen' },
      ]);
    });

    it('wat de gemeente al onder een ander nummer heeft, is een fout, en dan verandert er niets', () => {
      const basis = stand();
      const eigen: Stand = {
        ...basis,
        rijen: { ...basis.rijen, voorziening: [{ id: 'voorziening-eigen', naam: 'Begeleiding' }] },
      };
      expect(vergelijk(eigen, BESTAND, VANDAAG).fouten).toEqual([
        'voorziening begeleiding: de naam begeleiding hoort al bij voorziening voorziening-eigen',
      ]);
    });

    it('een noodgeval legt geen product vast dat vandaag al is gestopt', () => {
      const gestopt = met({
        voorzieningen: [{ ...begeleiding, product: { ...begeleiding.product, laatsteDag: '2027-02-14' } }],
      });
      expect(vergelijk(stand(), gestopt, VANDAAG).fouten).toEqual([]);
      expect(vergelijk(stand(), gestopt, nood).fouten).toEqual([
        'voorziening_product begeleiding: de laatste dag 2027-02-14 is voorbij, en het product zou vandaag ingaan',
      ]);
      expect(vergelijk(LEEG, gestopt, nood).fouten).toEqual([]);
    });
  });

  it('wat er vandaag geldt telt, niet wat nog moet ingaan', () => {
    const gepland = {
      ...ondertekening('wmo', { functie: 'afdelingsmanager Zorg', mandaatbesluit: 'Mandaatbesluit 2027' }),
      volgnummer: 2,
      geldtVan: kalenderdatum('2027-03-01'),
    };
    const nu = { ...stand(), ondertekeningen: [...stand().ondertekeningen, gepland] };
    expect(vergelijk(nu, BESTAND, VANDAAG)).toMatchObject({ wijzigingen: [], vanDeGemeente: [], ongewijzigd: 24 });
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
