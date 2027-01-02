import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BIJSTANDSWERK_VELDEN } from './voortgang.js';
import { BIJSTANDSZAAK_VELDEN, BijstandBehandelen } from './bijstand-behandelen.js';
import { bijstandsaanvraag, FEITEN_VAN_NORA, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import { GeenInkomensrol, type Inkomensmedewerker } from './inkomensmedewerker.js';
import {
  INKOMENSTEAM_VELDEN,
  InkomenswerkVerdelen,
  ToewijzenGeweigerd,
  ToewijzingVeranderd,
} from './inkomenswerk-verdelen.js';

// R-072 Verdelen en behandelen (docs/context/inkomen/regels.md), met de concept-cases V-I14 en V-I16 voor zover deze stap ze raakt. Synthetische ID's.
const namen = ['vlietdorp', 'heuvelstad'];
const VLIETDORP = parseGemeente('vlietdorp', namen);
const wie = (id: string, ...rollen: string[]): Inkomensmedewerker => ({ id, gemeente: VLIETDORP, rollen });
const IVO = wie('u-ivo', 'inkomensconsulent');
const IMRE = wie('u-imre', 'inkomensconsulent');
const TESSA = wie('u-tessa', 'inkomensteamleider');
const NU = '2027-02-22T10:00:00.000Z';
const BEOORDELEN = 'bijstand beoordelen';
const VERDELEN = 'inkomen werk verdelen';

let opslag: GeheugenInkomenswerk;
let inhoud: GeheugenInhoudsopslag;
let zaken: BijstandBehandelen;
let werk: InkomenswerkVerdelen;

beforeEach(() => {
  opslag = new GeheugenInkomenswerk();
  inhoud = new GeheugenInhoudsopslag();
  zaken = new BijstandBehandelen(opslag, inhoud, () => NU);
  werk = new InkomenswerkVerdelen(opslag, () => NU);
  opslag.teams = [
    {
      gemeente: 'vlietdorp',
      id: 'inkomen',
      naam: 'Team Inkomen',
      leiders: ['u-tessa'],
      consulenten: ['u-ivo', 'u-imre'],
    },
    { gemeente: 'vlietdorp', id: 'inkomen-oost', naam: 'Inkomen Oost', leiders: ['u-ander'], consulenten: ['u-inge'] },
  ];
  opslag.namen = { 'u-ivo': 'Ivo Synthetisch', 'u-imre': 'Imre Synthetisch' };
  opslag.personen = { 'p-nora': { voornamen: 'Nora', achternaam: 'Synthetisch', geboortedatum: '1992-02-09' } };
  opslag.aanvragen = [
    { gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1') },
    { gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-2', { datumVanOntvangst: kalenderdatum('2027-02-01') }) },
    { gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-3', { team: 'inkomen-oost' }) },
  ];
});

const auditVanaf = (vanaf = 0) =>
  opslag.audit.slice(vanaf).map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);
const geefAan = (naar: string, van: string | null = null, extra: object = {}, id = 'IA-1') =>
  werk.wijsToe(TESSA, id, { van, naar, ...extra });

describe('toewijzen, zien en oppakken', () => {
  it('de teamleider wijst toe, de consulent ziet de aanvraag en pakt haar bewust op', async () => {
    expect(await zaken.werkvoorraad(IVO)).toEqual([]);
    expect(await geefAan('u-ivo')).toEqual({ id: 'IA-1', consulent: 'u-ivo' });

    const regel = {
      id: 'IA-1',
      zaaknummer: '2027-000001',
      datumVanOntvangst: '2027-02-08',
      beslissing: { einddatum: '2027-04-05', uitleg: expect.stringContaining('acht weken'), staatStil: false },
      termijn: { status: 'ruim', resterendeDagen: 42 },
      stand: 'toegewezen',
      buitenDeRoute: [],
      besluit: 'geen concept',
      rekeningnummerNodig: false,
      vervolgNodig: false,
      sluitenNodig: false,
      wachtOp: 'consulent',
    };
    expect(await zaken.werkvoorraad(IVO)).toEqual([regel]);
    expect(await zaken.inzien(IVO, 'IA-1')).toEqual({
      ...regel,
      // Op de dag van aanvraag was zij nog 34; een dag later 35.
      inwoner: { naam: 'Nora Synthetisch', leeftijd: 34 },
      antwoorden: {
        leefvorm: 'alleen',
        inkomensmaand: '2027-01-01',
        maandinkomen: 144_805,
        getoondeGrens: 826_500,
        vermogen: null,
      },
      weg: 'portaal',
      kantoor: null,
      ontbrekendeOpgaven: [],
      instemmingPortaal: false,
      documenten: [],
      aanvulling: null,
      geslotenOp: null,
    });
    // Openen is geen oppakken.
    expect(opslag.oppakkingen).toEqual([]);
    expect(await zaken.pakOp(IVO, 'IA-1')).toEqual({ id: 'IA-1', stand: 'in behandeling' });
    expect((await zaken.werkvoorraad(IVO))[0]?.stand).toBe('in behandeling');
    expect(auditVanaf()).toEqual([
      ['u-tessa', 'toewijzen', 'inkomensaanvraag', 'IA-1', VERDELEN],
      ['u-ivo', 'raadplegen', 'inkomensaanvraag', 'IA-1', BEOORDELEN],
      ['u-ivo', 'raadplegen', 'inkomensaanvraag', 'IA-1', BEOORDELEN],
      ['u-ivo', 'oppakken', 'inkomensaanvraag', 'IA-1', BEOORDELEN],
      ['u-ivo', 'raadplegen', 'inkomensaanvraag', 'IA-1', BEOORDELEN],
    ]);
  });

  it('nog een keer oppakken verandert niets en geeft geen auditregel', async () => {
    await geefAan('u-ivo');
    await zaken.pakOp(IVO, 'IA-1');
    const na = opslag.audit.length;
    expect(await zaken.pakOp(IVO, 'IA-1')).toEqual({ id: 'IA-1', stand: 'in behandeling' });
    expect(opslag.oppakkingen).toHaveLength(1);
    expect(opslag.audit).toHaveLength(na);
  });

  it('V-I16: de consulent ziet waarom een aanvraag buiten de route valt, en behandelt haar gewoon', async () => {
    opslag.aanvragen = [
      { gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1', { buitenDeRoute: ['niet alleenstaand'] }) },
    ];
    opslag.feiten['IA-1'] = FEITEN_VAN_NORA.map((feit) =>
      feit.soort === 'leefvorm' ? { ...feit, leefvorm: 'met partner' } : feit,
    );
    await geefAan('u-ivo');
    expect((await zaken.inzien(IVO, 'IA-1')).buitenDeRoute).toEqual(['niet alleenstaand']);
    expect((await zaken.pakOp(IVO, 'IA-1')).stand).toBe('in behandeling');
  });

  it('de velden liggen vast: geen BSN en geen rekeningnummer', async () => {
    await geefAan('u-ivo');
    const [regel] = await zaken.werkvoorraad(IVO);
    expect(Object.keys(regel ?? {})).toEqual(BIJSTANDSWERK_VELDEN);
    expect(Object.keys(await zaken.inzien(IVO, 'IA-1'))).toEqual(BIJSTANDSZAAK_VELDEN);
  });

  it('de consulent met de meeste haast staat bovenaan: op uiterste beslisdatum', async () => {
    await geefAan('u-ivo');
    await geefAan('u-ivo', null, {}, 'IA-2');
    expect((await zaken.werkvoorraad(IVO)).map((r) => r.id)).toEqual(['IA-2', 'IA-1']);
  });
});

describe('het besluit van de Raad openen (R-072)', () => {
  const PDF = new TextEncoder().encode('%PDF-1.7 synthetisch');

  beforeEach(async () => {
    const bewaard = await inhoud.bewaar(VLIETDORP, PDF);
    const document = {
      soort: 'besluit van de Raad' as const,
      mediatype: 'application/pdf' as const,
      grootte: bewaard.grootte,
      sha256: bewaard.sha256,
      objectsleutel: bewaard.sleutel,
      objectversie: bewaard.versie,
      door: 'p-nora',
      herkomst: 'inwoner' as const,
      toegevoegdOp: '2027-02-08T09:20:00.000Z',
    };
    opslag.documenten = [
      { ...document, id: 'ID-1', aanvraag: 'IA-1' },
      { ...document, id: 'ID-2', aanvraag: 'IA-2' },
    ];
    await geefAan('u-ivo');
  });

  it('de consulent van de aanvraag krijgt de inhoud, met een auditregel op het document', async () => {
    expect((await zaken.inzien(IVO, 'IA-1')).documenten).toEqual([
      {
        id: 'ID-1',
        soort: 'besluit van de Raad',
        mediatype: 'application/pdf',
        grootte: PDF.length,
        toegevoegdOp: '2027-02-08T09:20:00.000Z',
      },
    ]);
    const vanaf = opslag.audit.length;
    expect(await zaken.haalDocument(IVO, 'IA-1', 'ID-1')).toEqual({
      id: 'ID-1',
      mediatype: 'application/pdf',
      inhoud: PDF,
    });
    expect(auditVanaf(vanaf)).toEqual([['u-ivo', 'raadplegen', 'inkomensdocument', 'ID-1', BEOORDELEN]]);
  });

  it.each([
    ['een document van een andere aanvraag', IVO, 'ID-2'],
    ['een andere consulent', IMRE, 'ID-1'],
    ['de teamleider', TESSA, 'ID-1'],
  ])('%s: niet gevonden, met één auditregel', async (_, medewerker, document) => {
    const vanaf = opslag.audit.length;
    await expect(zaken.haalDocument(medewerker, 'IA-1', document)).rejects.toEqual(new InkomensaanvraagNietGevonden());
    expect(auditVanaf(vanaf)).toEqual([
      [medewerker.id, 'raadplegen geweigerd', 'inkomensaanvraag', 'IA-1', BEOORDELEN],
    ]);
  });

  it('is de inhoud er niet, dan staat er geen raadpleging in de audit', async () => {
    inhoud.objecten.clear();
    const vanaf = opslag.audit.length;
    await expect(zaken.haalDocument(IVO, 'IA-1', 'ID-1')).rejects.toThrow();
    expect(auditVanaf(vanaf)).toEqual([]);
  });
});

describe('wat de teamleider ziet (IN-I5)', () => {
  it('alleen het eigen team, op beslisdatum, met de consulenten op naam en zonder de inhoud', async () => {
    opslag.aanvragen[0] = {
      gemeente: 'vlietdorp',
      aanvraag: bijstandsaanvraag('IA-1', { buitenDeRoute: ['pensioenleeftijd'] }),
    };
    await geefAan('u-ivo');
    const vanaf = opslag.audit.length;
    const teams = await werk.teams(TESSA);
    expect(
      teams.map((t) => [t.id, t.aanvragen.map((a) => [a.id, a.stand, a.consulent, a.wachtOp, a.termijn?.status])]),
    ).toEqual([
      [
        'inkomen',
        [
          ['IA-2', 'nog niet toegewezen', null, 'teamleider', 'ruim'],
          ['IA-1', 'toegewezen', 'u-ivo', 'consulent', 'ruim'],
        ],
      ],
    ]);
    expect(teams[0]?.consulenten.map((c) => c.naam)).toEqual(['Imre Synthetisch', 'Ivo Synthetisch']);
    for (const team of teams) {
      expect(Object.keys(team)).toEqual(INKOMENSTEAM_VELDEN.team);
      for (const a of team.aanvragen) expect(Object.keys(a)).toEqual(INKOMENSTEAM_VELDEN.aanvraag);
    }
    const alles = JSON.stringify(teams);
    for (const woord of ['Nora', '144805', '826500', 'pensioenleeftijd']) expect(alles).not.toContain(woord);
    expect(auditVanaf(vanaf)).toEqual([
      ['u-tessa', 'raadplegen', 'inkomensteam', 'inkomen', VERDELEN],
      ['u-tessa', 'raadplegen', 'inkomensaanvraag', 'IA-2', VERDELEN],
      ['u-tessa', 'raadplegen', 'inkomensaanvraag', 'IA-1', VERDELEN],
    ]);
  });

  it('boven het team de aanvragen waarbij de e-mail na 48 uur nog niet weg is (R-037 van wmo-melding)', async () => {
    opslag.openBerichten = [
      { aanvraag: 'IA-1', toegankelijkOp: '2027-02-20T09:59:59.000Z' },
      // Precies 48 uur, en een aanvraag van een ander team.
      { aanvraag: 'IA-2', toegankelijkOp: '2027-02-20T10:00:00.000Z' },
      { aanvraag: 'IA-3', toegankelijkOp: '2027-02-19T10:00:00.000Z' },
    ];
    expect((await werk.teams(TESSA)).map((t) => t.emailNietVerstuurd)).toEqual([
      [{ id: 'IA-1', zaaknummer: '2027-000001' }],
    ]);
  });
});

describe('herverdelen', () => {
  it('de vorige consulent heeft direct geen toegang meer; de nieuwe moet zelf oppakken', async () => {
    await geefAan('u-ivo');
    await zaken.pakOp(IVO, 'IA-1');
    const vanaf = opslag.audit.length;
    await geefAan('u-imre', 'u-ivo', { reden: 'afwezig' });
    expect(await zaken.werkvoorraad(IVO)).toEqual([]);
    await expect(zaken.inzien(IVO, 'IA-1')).rejects.toEqual(new InkomensaanvraagNietGevonden());
    await expect(zaken.pakOp(IVO, 'IA-1')).rejects.toEqual(new InkomensaanvraagNietGevonden());
    expect((await zaken.werkvoorraad(IMRE)).map((r) => r.stand)).toEqual(['toegewezen']);
    expect(auditVanaf(vanaf).map((r) => [r[0], r[1]])).toEqual([
      ['u-tessa', 'herverdelen'],
      ['u-ivo', 'raadplegen geweigerd'],
      ['u-ivo', 'oppakken geweigerd'],
      ['u-imre', 'raadplegen'],
    ]);
    expect(opslag.toewijzingen).toMatchObject([
      { nummer: 1, consulent: 'u-ivo', reden: null },
      { nummer: 2, consulent: 'u-imre', reden: 'afwezig', actor: 'u-tessa', tijdstip: NU },
    ]);
  });

  it('op een verouderde lijst: `toewijzing veranderd`; een invoerfout: de reden. Er verandert niets', async () => {
    await geefAan('u-ivo');
    await expect(geefAan('u-imre')).rejects.toEqual(new ToewijzingVeranderd());
    await expect(geefAan('u-imre', 'u-ivo')).rejects.toEqual(new ToewijzenGeweigerd('reden ontbreekt'));
    await expect(geefAan('', 'u-ivo')).rejects.toEqual(new ToewijzenGeweigerd('consulent ontbreekt'));
    await expect(geefAan('u-ivo', 'u-ivo', { reden: 'afwezig' })).rejects.toEqual(
      new ToewijzenGeweigerd('nieuwe consulent is dezelfde als de huidige'),
    );
    expect(opslag.toewijzingen).toHaveLength(1);
    expect(auditVanaf(1).map((r) => r[1])).toEqual(Array(4).fill('toewijzen geweigerd'));
  });

  it.each([
    ['een consulent van een ander team', TESSA, 'u-inge', 'IA-1'],
    ['de teamleider zelf', TESSA, 'u-tessa', 'IA-1'],
    ['een aanvraag van een ander team', TESSA, 'u-inge', 'IA-3'],
    ['een nummer dat niet bestaat', TESSA, 'u-ivo', 'IA-9'],
    ['een consulent die zelf toewijst', IVO, 'u-ivo', 'IA-1'],
  ])('%s: niet gevonden, met één auditregel', async (_, medewerker, naar, id) => {
    await expect(werk.wijsToe(medewerker, id, { van: null, naar })).rejects.toEqual(new InkomensaanvraagNietGevonden());
    expect(auditVanaf()).toEqual([[medewerker.id, 'toewijzen geweigerd', 'inkomensaanvraag', id, VERDELEN]]);
    expect(opslag.toewijzingen).toEqual([]);
  });

  it('een bezette aanvraag: bezet, met een auditregel, en er verandert niets', async () => {
    await geefAan('u-ivo');
    opslag.bezet = true;
    await expect(geefAan('u-imre', 'u-ivo', { reden: 'afwezig' })).rejects.toBeInstanceOf(MeldingBezet);
    await expect(zaken.pakOp(IVO, 'IA-1')).rejects.toBeInstanceOf(MeldingBezet);
    expect(auditVanaf(1).map((r) => r[1])).toEqual(['toewijzen bezet', 'oppakken bezet']);
  });
});

describe('wie er niets van ziet (V-I14)', () => {
  it.each([
    ['een consulent van de Wmo', ['consulent']],
    ['een jeugdconsulent', ['jeugdconsulent']],
    ['een teamleider van de Wmo die ook besluit', ['teamleider', 'besluitvormer']],
    ['de inkomensteamleider', ['inkomensteamleider']],
    ['de uitkeringsadministrateur', ['uitkeringsadministrateur']],
    ['een beheerder', ['beheerder']],
  ])('%s met het nummer van de aanvraag: niet gevonden, en geen lijst', async (_, rollen) => {
    // Zelfs als de aanvraag aan dit ID zou zijn toegewezen: zonder de rol is er geen toegang.
    await geefAan('u-ivo');
    const vreemd = wie('u-ivo', ...rollen);
    await expect(zaken.inzien(vreemd, 'IA-1')).rejects.toEqual(new InkomensaanvraagNietGevonden());
    await expect(zaken.pakOp(vreemd, 'IA-1')).rejects.toEqual(new InkomensaanvraagNietGevonden());
    await expect(zaken.werkvoorraad(vreemd)).rejects.toEqual(new GeenInkomensrol());
    if (!rollen.includes('inkomensteamleider')) await expect(werk.teams(vreemd)).rejects.toEqual(new GeenInkomensrol());
  });

  it('een consulent in een andere gemeente vindt het nummer niet', async () => {
    await geefAan('u-ivo');
    const elders = { ...IVO, gemeente: parseGemeente('heuvelstad', namen) };
    await expect(zaken.inzien(elders, 'IA-1')).rejects.toEqual(new InkomensaanvraagNietGevonden());
    expect(await zaken.werkvoorraad(elders)).toEqual([]);
  });
});
