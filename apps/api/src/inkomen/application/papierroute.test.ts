import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { alsBrpPersoon } from '../../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../../personen/adapters/testinwoners.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { vrijeTestnummers } from '../../testhulp/bsn.testhulp.js';
import { centen } from '../domain/centen.js';
import { EigenBijstandsaanvragen } from './eigen-bijstandsaanvragen.js';
import { GeheugenInkomensopslag } from './geheugen-inkomensopslag.testhulp.js';
import { InkomensinvoerGeweigerd } from './inkomensfouten.js';
import { GeenInkomensrol, type Inkomensmedewerker } from './inkomensmedewerker.js';
import {
  GEVONDEN_AANVRAGER_VELDEN,
  PapierenAanvraagAannemen,
  type Papierinvoer,
} from './papieren-aanvraag-aannemen.js';

// R-097 Een aanvraag op papier aannemen (docs/context/inkomen/regels.md; V-I12 en V-I39). Karolien uit de testset van RvIG vraagt aan; de brief is verzonnen.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const IMKE: Inkomensmedewerker = { id: 'u-imke', gemeente: VLIETDORP, rollen: ['inkomensteamleider'] };
const DOEL = 'bijstandsaanvraag aannemen';
const BSN = String(TESTINWONERS.karolien.bsn);
const [ONBEKEND = ''] = vrijeTestnummers();
const PDF = new TextEncoder().encode('%PDF-1.7 synthetisch');
const fout = (reden: InkomensinvoerGeweigerd['reden']) => new InkomensinvoerGeweigerd(reden);

const LEGE_BRIEF: Papierinvoer = {
  bsn: BSN,
  weg: 'post',
  ontvangenOp: kalenderdatum('2027-02-08'),
  leefvorm: null,
  maandinkomen: null,
  vermogen: null,
  rekeningnummer: null,
  kantoor: null,
  scan: PDF,
  inzending: 'sleutel-1',
};
const BRIEF: Papierinvoer = {
  ...LEGE_BRIEF,
  leefvorm: 'alleen',
  maandinkomen: centen(144_805),
  vermogen: { getoondeGrens: centen(826_500), bedrag: null },
  rekeningnummer: 'nl91 abna 0417 1643 00',
};

let nu: string;
let opslag: GeheugenInkomensopslag;
let inhoud: GeheugenInhoudsopslag;
let papier: PapierenAanvraagAannemen;

beforeEach(() => {
  let teller = 0;
  nu = '2027-02-10T09:15:00.000Z';
  opslag = new GeheugenInkomensopslag();
  opslag.teamrollen = { 'u-ivo': ['inkomensconsulent'], 'u-imke': ['inkomensteamleider'] };
  inhoud = new GeheugenInhoudsopslag();
  const brp = {
    bevraag: async (_: unknown, bsn: string) => (bsn === BSN ? alsBrpPersoon(TESTINWONERS.karolien) : undefined),
  };
  papier = new PapierenAanvraagAannemen(
    opslag,
    inhoud,
    brp,
    () => nu,
    () => String((teller += 1)),
  );
});

/** De regels van de medewerker; het koppelen heeft eigen tests. */
const audit = () =>
  opslag.audit
    .map(({ regel }) => regel)
    .filter((r) => r.objecttype !== 'persoon')
    .map((r) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);

describe('het formulier (R-097)', () => {
  it('vraagt het inkomen over de maand vóór de dag van ontvangst, met de grens van die dag', async () => {
    expect(await papier.formulier(IVO, kalenderdatum('2027-01-31'))).toEqual({
      inkomensmaand: '2026-12-01',
      vermogensgrens: 826_500,
      vermogensgrensMetPartner: 1_653_000,
    });
    expect(opslag.audit).toEqual([]);
  });

  it.each([
    ['2027-02-11', 'datum in de toekomst'],
    ['2026-12-31', 'geen vermogensgrens bekend'],
  ] as const)('op %s kan het niet: %s', async (dag, reden) => {
    await expect(papier.formulier(IVO, kalenderdatum(dag))).rejects.toEqual(fout(reden));
  });
});

describe('het BSN opzoeken (R-097)', () => {
  it('geeft alleen naam, geboortedatum en adres, maakt niemand aan en schrijft een auditregel zonder BSN', async () => {
    const gevonden = await papier.zoekOp(IVO, BSN);
    const { voornamen, achternaam, geboortedatum } = TESTINWONERS.karolien;
    expect(gevonden).toMatchObject({ naam: `${voornamen} ${achternaam}`, geboortedatum });
    expect(Object.keys(gevonden)).toEqual([...GEVONDEN_AANVRAGER_VELDEN]);
    expect(opslag.personen).toEqual([]);
    expect(audit()).toEqual([['u-ivo', 'raadplegen', 'inkomensopzoeking', '1', DOEL]]);
    expect(JSON.stringify(opslag.audit)).not.toContain(BSN);
  });

  it('kent de gemeente de inwoner al, dan noemt de auditregel het interne nummer', async () => {
    await papier.neemAan(IVO, BRIEF);
    opslag.audit = [];
    await papier.zoekOp(IVO, BSN);
    expect(audit()).toEqual([['u-ivo', 'raadplegen', 'inkomensopzoeking', opslag.personen[0]?.id, DOEL]]);
  });

  it.each([
    ['123', 'bsn klopt niet'],
    [ONBEKEND, 'bsn onbekend'],
  ] as const)('%s: %s', async (bsn, reden) => {
    await expect(papier.zoekOp(IVO, bsn)).rejects.toEqual(fout(reden));
    expect(audit()).toEqual([['u-ivo', 'raadplegen geweigerd', 'inkomensopzoeking', '1', DOEL]]);
  });
});

describe('aannemen (R-097)', () => {
  it('V-I39: de dag van ontvangst telt, en de medewerker die de brief overnam staat erbij', async () => {
    const { id, zaaknummer } = await papier.neemAan(IVO, BRIEF);
    expect(zaaknummer).toMatch(/^\d{4}-\d{6}$/);
    expect(opslag.aanvragen).toMatchObject([
      {
        id,
        team: 'team-inkomen',
        ontvangenOp: nu,
        datumVanOntvangst: '2027-02-08',
        persoon: opslag.personen[0]?.id,
        buitenDeRoute: [],
        instemmingPortaalOp: null,
        weg: 'post',
        kantoor: null,
        ingevoerdDoor: 'u-ivo',
      },
    ]);
    expect(opslag.feiten.map(({ feit, vastlegging }) => [feit.soort, feit.bekendOp, vastlegging])).toEqual(
      ['inkomen', 'vermogen', 'leefvorm'].map((soort) => [
        soort,
        '2027-02-08',
        { aanvraag: id, herkomst: 'op papier', door: 'u-ivo', op: nu },
      ]),
    );
    expect(opslag.rekeningen).toMatchObject([{ volgnummer: 1, nummer: 'NL91ABNA0417164300' }]);
    expect(opslag.documenten).toMatchObject([
      { aanvraag: id, soort: 'aanvraag op papier', door: 'u-ivo', herkomst: 'medewerker' },
    ]);
    // Zonder instemming komt er niets in het portaal (B-007 art. 2:8).
    expect(opslag.berichten).toEqual([]);
    expect(audit()).toEqual([
      ['u-ivo', 'aannemen', 'inkomensaanvraag', id, DOEL],
      ['u-ivo', 'toevoegen', 'inkomensdocument', opslag.documenten[0]?.id, DOEL],
    ]);
  });

  it('een brief die niets zegt dan wie aanvraagt, is ook een aanvraag; de inwoner ziet in het portaal wat ontbreekt', async () => {
    const { id } = await papier.neemAan(IVO, LEGE_BRIEF);
    expect([opslag.feiten, opslag.rekeningen]).toEqual([[], []]);
    expect(opslag.aanvragen[0]?.buitenDeRoute).toEqual([]);
    const eigen = new EigenBijstandsaanvragen(opslag, () => nu);
    const karolien = { id: 'sub-k', gemeente: VLIETDORP, rollen: ['inwoner'], bsn: parseBsn(BSN) };
    expect(await eigen.inzien(karolien, id)).toMatchObject({
      weg: 'post',
      datumVanOntvangst: '2027-02-08',
      leefvorm: null,
      maandinkomen: null,
      inkomensmaand: null,
      getoondeGrens: null,
      vermogen: null,
      rekeningnummer: null,
      instemmingPortaal: false,
      kanNogInstemmen: true,
    });
  });

  it('V-I12: vraagt het kantoor om het geld, dan gaat de aanvraag buiten de route; zonder die vraag niet', async () => {
    const kantoor = { naam: ' Kantoor Voorbeeld ', wilBetaling: true };
    await papier.neemAan(IVO, { ...BRIEF, kantoor });
    await papier.neemAan(IVO, { ...BRIEF, kantoor: { ...kantoor, wilBetaling: false }, inzending: 'sleutel-2' });
    expect(opslag.aanvragen.map((a) => [a.kantoor?.naam, a.buitenDeRoute])).toEqual([
      ['Kantoor Voorbeeld', ['kantoor vraagt betaling']],
      ['Kantoor Voorbeeld', []],
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain('Kantoor');
  });

  it('de teamleider heeft een eigen doel, zodat de inwoner de juiste rol ziet', async () => {
    await papier.neemAan(IMKE, BRIEF);
    expect(audit()[0]).toMatchObject([
      'u-imke',
      'aannemen',
      'inkomensaanvraag',
      expect.any(String),
      `${DOEL} als teamleider`,
    ]);
  });

  it.each<[string, Partial<Papierinvoer>, InkomensinvoerGeweigerd['reden']]>([
    ['een BSN dat niet klopt', { bsn: '123456789' }, 'bsn klopt niet'],
    ['een BSN dat de BRP niet kent', { bsn: ONBEKEND }, 'bsn onbekend'],
    ['een lege scan', { scan: new Uint8Array() }, 'het document is leeg'],
    ['een ander bestand', { scan: new TextEncoder().encode('tekst') }, 'alleen PDF, JPEG of PNG'],
    ['een verkeerd rekeningnummer', { rekeningnummer: 'NL00 ABNA 0417 1643 00' }, 'rekeningnummer klopt niet'],
    ['een dag in de toekomst', { ontvangenOp: kalenderdatum('2027-02-11') }, 'datum in de toekomst'],
    ['een kantoor zonder naam', { kantoor: { naam: ' ', wilBetaling: false } }, 'geen naam van het kantoor'],
  ])('%s: niets opgeslagen, één auditregel, en geen gegevens in de fout', async (_, anders, reden) => {
    await expect(papier.neemAan(IVO, { ...BRIEF, ...anders })).rejects.toEqual(fout(reden));
    expect([opslag.aanvragen, opslag.personen, opslag.documenten]).toEqual([[], [], []]);
    expect(audit()).toEqual([['u-ivo', 'aannemen geweigerd', 'inkomensopzoeking', expect.any(String), DOEL]]);
  });

  it('zonder team voor nieuwe zaken is er niets opgeslagen', async () => {
    opslag.team = undefined;
    await expect(papier.neemAan(IVO, BRIEF)).rejects.toEqual(fout('gemeente niet ingesteld'));
    expect(opslag.aanvragen).toEqual([]);
    expect(audit().map(([, handeling]) => handeling)).toEqual(['aannemen geweigerd']);
  });

  it('is de database bezet, dan staat dat in de audit', async () => {
    opslag.bezet = true;
    await expect(papier.neemAan(IVO, BRIEF)).rejects.toBeInstanceOf(MeldingBezet);
    expect(audit().map(([, handeling]) => handeling)).toEqual(['aannemen bezet']);
  });
});

describe('wie het mag (R-097)', () => {
  it.each([
    ['een consulent zonder team', { ...IVO, id: 'u-zonder-team' }],
    ['wie in het team alleen teamleider is, en in het token consulent', { ...IVO, id: 'u-imke' }],
  ])('%s niet, met een auditregel per poging', async (_, wie) => {
    await expect(papier.zoekOp(wie, BSN)).rejects.toBeInstanceOf(GeenInkomensrol);
    await expect(papier.neemAan(wie, BRIEF)).rejects.toBeInstanceOf(GeenInkomensrol);
    expect(opslag.aanvragen).toEqual([]);
    expect(audit().map(([actor, handeling]) => [actor, handeling])).toEqual([
      [wie.id, 'raadplegen geweigerd'],
      [wie.id, 'aannemen geweigerd'],
    ]);
  });

  it.each(['consulent', 'jeugdconsulent', 'inkomensbesluitvormer', 'uitkeringsadministrateur', 'inwoner'])(
    'de rol %s niet',
    async (rol) => {
      const wie = { ...IVO, rollen: [rol] };
      await expect(papier.formulier(wie, kalenderdatum('2027-02-08'))).rejects.toBeInstanceOf(GeenInkomensrol);
      await expect(papier.zoekOp(wie, BSN)).rejects.toBeInstanceOf(GeenInkomensrol);
      await expect(papier.neemAan(wie, BRIEF)).rejects.toBeInstanceOf(GeenInkomensrol);
    },
  );
});

describe('dezelfde inzending nog een keer (ADR-0046)', () => {
  it('geeft het antwoord van de eerste keer, ook een dag later', async () => {
    const eerste = await papier.neemAan(IVO, { ...BRIEF, kantoor: { naam: ' Voorbeeld', wilBetaling: false } });
    opslag.audit = [];
    nu = '2027-02-11T09:15:00.000Z';
    expect(await papier.neemAan(IVO, { ...BRIEF, kantoor: { naam: 'Voorbeeld', wilBetaling: false } })).toEqual(eerste);
    expect([opslag.aanvragen.length, opslag.documenten.length]).toEqual([1, 1]);
    expect(audit()).toEqual([['u-ivo', 'aannemen herhaald', 'inkomensaanvraag', eerste.id, DOEL]]);
  });

  it('ook als de eerste op hetzelfde moment nog bezig was', async () => {
    const eerste = await papier.neemAan(IVO, BRIEF);
    opslag.zietInzendingenPasNaBotsing = true;
    expect(await papier.neemAan(IVO, BRIEF)).toEqual(eerste);
    expect(opslag.aanvragen).toHaveLength(1);
  });

  it.each<[string, Partial<Papierinvoer>]>([
    ['een andere weg', { weg: 'balie' }],
    ['een andere dag', { ontvangenOp: kalenderdatum('2027-02-09') }],
    ['een ander antwoord', { leefvorm: 'met kind' }],
    ['een ander inkomen', { maandinkomen: null }],
    ['een ander rekeningnummer', { rekeningnummer: null }],
    ['een kantoor', { kantoor: { naam: 'Voorbeeld', wilBetaling: false } }],
    ['een andere scan', { scan: new TextEncoder().encode('%PDF-1.7 anders') }],
  ])('%s met dezelfde sleutel: 409, en er komt niets bij', async (_, anders) => {
    await papier.neemAan(IVO, BRIEF);
    await expect(papier.neemAan(IVO, { ...BRIEF, ...anders })).rejects.toBeInstanceOf(InzendingAlOntvangen);
    expect(opslag.aanvragen).toHaveLength(1);
  });
});
