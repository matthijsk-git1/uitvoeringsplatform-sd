import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { alsBrpPersoon } from '../../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../../personen/adapters/testinwoners.js';
import type { BrpPersoon } from '../../personen/application/brp.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { vrijeTestnummers } from '../../testhulp/bsn.testhulp.js';
import { centen } from '../domain/centen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import {
  type Aanvraaginvoer,
  BijstandAanvragen,
  BijstandsaanvraagGeweigerd,
  type Partneropgave,
  type RedenNietAangevraagd,
} from './bijstand-aanvragen.js';
import { GeheugenInkomensopslag, VERMOGENSGRENS_2027 } from './geheugen-inkomensopslag.testhulp.js';
import { InkomensinvoerGeweigerd } from './inkomensfouten.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';
import { PapierenAanvraagAannemen, type Papierinvoer } from './papieren-aanvraag-aannemen.js';
import { PartnertoestemmingGeven, ToestemmingPastNiet } from './partnertoestemming-geven.js';

// R-098 De partner bij een aanvraag (docs/context/inkomen/regels.md; ADR-0056; V-I40). Karolien vraagt aan met Karel als partner; dat ze een stel zijn is verzonnen.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
type Account = 'karolien' | 'karel' | 'kees';
const inwoner = (account: Account, rollen: readonly string[] = ['inwoner']): Inwoner => ({
  id: `sub-${account}`,
  gemeente: VLIETDORP,
  rollen,
  bsn: parseBsn(TESTINWONERS[account].bsn),
});
const KAROLIEN = inwoner('karolien');
const KAREL = inwoner('karel');
const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const [ONBEKEND = ''] = vrijeTestnummers();
const VAN_KAREL = {
  soort: 'gegevens',
  bsn: TESTINWONERS.karel.bsn,
  geboortedatum: kalenderdatum(TESTINWONERS.karel.geboortedatum),
} as const satisfies Partneropgave;
const GRENS_SAMEN = centen(1_653_000);
const INVOER: Aanvraaginvoer = {
  leefvorm: 'met partner',
  partner: VAN_KAREL,
  inkomensmaand: kalenderdatum('2027-01-01'),
  maandinkomen: centen(250_000),
  getoondeGrens: GRENS_SAMEN,
  vermogen: null,
  rekeningnummer: 'NL91ABNA0417164300',
  instemmingPortaal: true,
};

let nu: string;
let opslag: GeheugenInkomensopslag;
let brp: Map<string, BrpPersoon>;
let aanvragen: BijstandAanvragen;
let papier: PapierenAanvraagAannemen;
let toestemming: PartnertoestemmingGeven;

beforeEach(() => {
  let teller = 0;
  nu = '2027-02-08T09:15:00.000Z';
  opslag = new GeheugenInkomensopslag();
  opslag.teamrollen = { 'u-ivo': ['inkomensconsulent'] };
  brp = new Map(
    (['karolien', 'karel', 'kees'] as const).map((a) => [String(TESTINWONERS[a].bsn), alsBrpPersoon(TESTINWONERS[a])]),
  );
  const bron = { bevraag: async (_: unknown, bsn: string) => brp.get(bsn) };
  const klok = () => nu;
  const nieuwId = () => String((teller += 1));
  aanvragen = new BijstandAanvragen(opslag, bron, klok, nieuwId);
  papier = new PapierenAanvraagAannemen(opslag, new GeheugenInhoudsopslag(), bron, klok, nieuwId);
  toestemming = new PartnertoestemmingGeven(opslag, klok);
});

const persoon = (account: Account) => opslag.personen.find((p) => p.bsn === TESTINWONERS[account].bsn)?.id;
const audit = () =>
  opslag.audit
    .map(({ regel }) => regel)
    .filter((r) => r.objecttype !== 'persoon')
    .map((r) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);
const buiten = () => opslag.aanvragen.at(-1)?.buitenDeRoute;
const metGeboortedatum = (account: Account, geboortedatum: string) =>
  brp.set(TESTINWONERS[account].bsn, { ...alsBrpPersoon(TESTINWONERS[account]), geboortedatum });

describe('aanvragen met een partner in het portaal (R-098)', () => {
  it('V-I40: de partner staat bij de aanvraag, met een auditregel, en de aanvraag past in de route', async () => {
    const { id, ontvangstbevestiging } = await aanvragen.vraagAan(KAROLIEN, INVOER);
    expect(opslag.aanvragen).toMatchObject([
      {
        id,
        persoon: persoon('karolien'),
        partner: { persoon: persoon('karel'), koppelherkomst: expect.any(String) as string },
        buitenDeRoute: [],
      },
    ]);
    expect(ontvangstbevestiging.behandeling).toBeNull();
    // De aanvrager kan niet voor de partner antwoorden: er is alleen een partner, nog geen toestemming.
    expect(opslag.feiten.map((f) => f.feit.soort)).toEqual(['inkomen', 'vermogen', 'leefvorm']);
    expect(audit()).toEqual([
      [persoon('karolien'), 'partner opzoeken', 'inkomensopzoeking', persoon('karel'), 'bijstand aanvragen'],
      [persoon('karolien'), 'aanvragen', 'inkomensaanvraag', id, 'bijstand aanvragen'],
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain(TESTINWONERS.karel.bsn);
  });

  it.each<[string, Partial<Aanvraaginvoer>, RedenNietAangevraagd]>([
    [
      'een andere geboortedatum',
      { partner: { ...VAN_KAREL, geboortedatum: kalenderdatum('1990-01-01') } },
      'partner niet gevonden',
    ],
    ['een BSN dat de BRP niet kent', { partner: { ...VAN_KAREL, bsn: ONBEKEND } }, 'partner niet gevonden'],
    ['iets dat geen BSN is', { partner: { ...VAN_KAREL, bsn: '123' } }, 'partner niet gevonden'],
    ['het eigen BSN', { partner: { ...VAN_KAREL, bsn: TESTINWONERS.karolien.bsn } }, 'partner is de aanvrager'],
    ['een partner bij wie alleen woont', { leefvorm: 'alleen' }, 'partner past niet bij de leefvorm'],
    ['de grens voor een alleenstaande', { getoondeGrens: centen(826_500) }, 'grens gewijzigd'],
  ])('%s: er ontstaat niets, en de melding zegt niet wat er mis is', async (_, over, reden) => {
    await expect(aanvragen.vraagAan(KAROLIEN, { ...INVOER, ...over })).rejects.toEqual(
      new BijstandsaanvraagGeweigerd(reden),
    );
    expect([opslag.aanvragen, opslag.personen]).toEqual([[], []]);
    expect(audit().map(([, handeling]) => handeling)).toEqual([
      ...(reden === 'partner niet gevonden' ? ['partner opzoeken geweigerd'] : []),
      'aanvragen geweigerd',
    ]);
  });

  it('zonder grens voor een stel kan de partner er niet bij, en zonder partner vraagt iemand gewoon aan', async () => {
    opslag.normen = [VERMOGENSGRENS_2027];
    expect(await aanvragen.formulier(KAROLIEN)).toMatchObject({ vermogensgrensMetPartner: null });
    await expect(aanvragen.vraagAan(KAROLIEN, INVOER)).rejects.toEqual(
      new BijstandsaanvraagGeweigerd('gemeente niet ingesteld'),
    );
    const alleen = { ...INVOER, leefvorm: 'alleen', partner: undefined, getoondeGrens: centen(826_500) } as const;
    await aanvragen.vraagAan(KAROLIEN, alleen);
    expect(opslag.aanvragen).toMatchObject([{ partner: null, buitenDeRoute: [] }]);
  });

  it.each(['zaak tussen partners', 'eerst een gesprek'] as const)(
    '%s: over de partner staat er niets, en een medewerker behandelt de aanvraag',
    async (soort) => {
      const invoer = { ...INVOER, partner: { soort }, getoondeGrens: centen(826_500) };
      const { ontvangstbevestiging } = await aanvragen.vraagAan(KAROLIEN, invoer);
      expect(opslag.aanvragen).toMatchObject([{ partner: null, buitenDeRoute: [soort] }]);
      expect(ontvangstbevestiging.behandeling?.uitleg).toContain('Een medewerker');
      expect(opslag.personen).toHaveLength(1);
      expect(audit().map(([, handeling]) => handeling)).toEqual(['aanvragen']);
    },
  );

  it('de leeftijd van de partner komt uit de BRP', async () => {
    metGeboortedatum('karel', '2008-01-01');
    await aanvragen.vraagAan(KAROLIEN, {
      ...INVOER,
      partner: { ...VAN_KAREL, geboortedatum: kalenderdatum('2008-01-01') },
    });
    expect(buiten()).toEqual(['partner jonger dan 21']);
  });

  it('heeft een van beiden al een periode alleen, dan behandelt een medewerker de aanvraag; een periode samen telt gewoon (R-099)', async () => {
    opslag.normen = [...opslag.normen, { ...VERMOGENSGRENS_2027, id: '9', naam: 'draagkrachtperiode', waarde: 12 }];
    await aanvragen.vraagAan(KAROLIEN, INVOER);
    expect(buiten()).toEqual([]);
    const [nora = '', sam = ''] = [persoon('karolien'), persoon('karel')];
    const periode = {
      begin: kalenderdatum('2026-09-01'),
      einde: kalenderdatum('2027-08-31'),
      vaststelling: 1,
      bedrag: centen(0),
      verbruik: [],
    };
    opslag.perioden = [{ ...periode, personen: [sam, nora] }];
    await aanvragen.vraagAan(KAROLIEN, INVOER);
    expect(buiten()).toEqual([]);
    opslag.perioden = [{ ...periode, personen: [sam] }];
    await aanvragen.vraagAan(KAROLIEN, INVOER);
    expect(buiten()).toEqual(['andere draagkrachtperiode']);
  });

  it('dezelfde sleutel met een andere partner of zonder partner wordt geweigerd; met dezelfde niet (ADR-0046)', async () => {
    const invoer = { ...INVOER, inzending: '6f8b7f0a-0000-4000-8000-000000000005' };
    const eerste = await aanvragen.vraagAan(KAROLIEN, invoer);
    expect(await aanvragen.vraagAan(KAROLIEN, invoer)).toEqual(eerste);
    const kees = { ...VAN_KAREL, bsn: TESTINWONERS.kees.bsn };
    for (const partner of [kees, { soort: 'eerst een gesprek' } as const, undefined]) {
      await expect(aanvragen.vraagAan(KAROLIEN, { ...invoer, partner })).rejects.toBeInstanceOf(InzendingAlOntvangen);
    }
    expect(opslag.aanvragen).toHaveLength(1);
  });
});

describe('een partner in een brief (R-098)', () => {
  const BRIEF: Papierinvoer = {
    bsn: TESTINWONERS.karolien.bsn,
    partner: { soort: 'gegevens', bsn: TESTINWONERS.karel.bsn, toestemming: true },
    weg: 'post',
    ontvangenOp: kalenderdatum('2027-02-05'),
    leefvorm: 'met partner',
    maandinkomen: centen(250_000),
    vermogen: { getoondeGrens: GRENS_SAMEN, bedrag: null },
    rekeningnummer: null,
    kantoor: null,
    scan: new TextEncoder().encode('%PDF-1.7 synthetisch'),
    inzending: 'sleutel-1',
  };

  it('tekende de partner mee, dan is er toestemming, van de dag waarop de brief binnenkwam', async () => {
    const { id } = await papier.neemAan(IVO, BRIEF);
    expect(opslag.aanvragen).toMatchObject([{ partner: { persoon: persoon('karel') }, buitenDeRoute: [] }]);
    expect(opslag.feiten.at(-1)).toMatchObject({
      vastlegging: { aanvraag: id, herkomst: 'op papier', door: 'u-ivo' },
      feit: { soort: 'toestemming partner', toestemming: 'ja', geldtVanaf: '2027-02-05' },
    });
    expect(audit()[0]).toEqual([
      'u-ivo',
      'partner opzoeken',
      'inkomensopzoeking',
      persoon('karel'),
      'bijstandsaanvraag aannemen',
    ]);
  });

  it('tekende de partner niet, dan is er geen antwoord; een nee maakt het systeem er niet van', async () => {
    await papier.neemAan(IVO, { ...BRIEF, partner: { ...VAN_KAREL, toestemming: false } });
    expect(opslag.feiten.map((f) => f.feit.soort)).toEqual(['inkomen', 'vermogen', 'leefvorm']);
  });

  it.each<[string, Partial<Papierinvoer>, InkomensinvoerGeweigerd['reden']]>([
    ['geen BSN', { partner: { soort: 'gegevens', bsn: '12', toestemming: true } }, 'bsn partner klopt niet'],
    [
      'een BSN dat de BRP niet kent',
      { partner: { soort: 'gegevens', bsn: ONBEKEND, toestemming: true } },
      'bsn partner onbekend',
    ],
    [
      'het BSN van de aanvrager',
      { partner: { soort: 'gegevens', bsn: TESTINWONERS.karolien.bsn, toestemming: true } },
      'partner is de aanvrager',
    ],
    ['een leefvorm zonder partner', { leefvorm: 'alleen' }, 'partner past niet bij de leefvorm'],
  ])('%s: er ontstaat niets', async (_, over, reden) => {
    await expect(papier.neemAan(IVO, { ...BRIEF, ...over })).rejects.toEqual(new InkomensinvoerGeweigerd(reden));
    expect([opslag.aanvragen, opslag.personen, opslag.documenten]).toEqual([[], [], []]);
    expect(audit().map(([, handeling]) => handeling)).toEqual(['aannemen geweigerd']);
  });

  it('dezelfde brief nog een keer is dezelfde aanvraag; met een andere partner niet (ADR-0046)', async () => {
    const eerste = await papier.neemAan(IVO, BRIEF);
    expect(await papier.neemAan(IVO, BRIEF)).toEqual(eerste);
    const kees = { soort: 'gegevens', bsn: TESTINWONERS.kees.bsn, toestemming: true } as const;
    await expect(papier.neemAan(IVO, { ...BRIEF, partner: kees })).rejects.toBeInstanceOf(InzendingAlOntvangen);
  });
});

describe('toestemming geven (R-098)', () => {
  const DOEL = 'bijstand toestemming geven';
  const antwoorden = () =>
    opslag.feiten.flatMap(({ feit, vastlegging: v }) =>
      feit.soort === 'toestemming partner'
        ? [[feit.toestemming, feit.volgnummer, feit.geldtVanaf, v.herkomst, v.door]]
        : [],
    );
  let id: string;
  beforeEach(async () => {
    ({ id } = await aanvragen.vraagAan(KAROLIEN, INVOER));
    opslag.audit = [];
    nu = '2027-02-10T09:15:00.000Z';
  });

  it('V-I40: Karel stemt in, een tweede keer verandert niets, en een ander antwoord geldt daarna', async () => {
    const karel = persoon('karel');
    await toestemming.antwoord(KAREL, id, 'ja');
    await toestemming.antwoord(KAREL, id, 'ja');
    expect(antwoorden()).toEqual([['ja', 4, '2027-02-10', 'partner', karel]]);
    await toestemming.antwoord(KAREL, id, 'nee');
    expect(antwoorden().at(-1)).toEqual(['nee', 5, '2027-02-10', 'partner', karel]);
    expect(audit()).toEqual(
      ['toestemming geven', 'toestemming geven herhaald', 'toestemming niet geven'].map((handeling) => [
        karel,
        handeling,
        'inkomensaanvraag',
        id,
        DOEL,
      ]),
    );
  });

  it.each<[string, Inwoner, string?]>([
    ['de aanvrager zelf', KAROLIEN],
    ['een ander', inwoner('kees')],
    ['een nummer dat niet bestaat', KAREL, 'IA-bestaat-niet'],
  ])('%s: bestaat niet, met een auditregel', async (_, wie, nummer = id) => {
    await expect(toestemming.antwoord(wie, nummer, 'ja')).rejects.toEqual(new InkomensaanvraagNietGevonden());
    expect(antwoorden()).toEqual([]);
    expect(audit()).toMatchObject([
      [expect.any(String), 'toestemming geven geweigerd', 'inkomensaanvraag', nummer, DOEL],
    ]);
  });

  it('is er al besloten, dan verandert het antwoord niets meer', async () => {
    opslag.vastgesteld.add(id);
    await expect(toestemming.antwoord(KAREL, id, 'nee')).rejects.toBeInstanceOf(ToestemmingPastNiet);
    expect(antwoorden()).toEqual([]);
    expect(audit().map(([, handeling]) => handeling)).toEqual(['toestemming niet geven geweigerd']);
  });

  it('zonder de rol inwoner kan het niet, en een lock die te lang bezet is geeft een auditregel (ADR-0033)', async () => {
    const medewerker = inwoner('karel', ['inkomensconsulent']);
    await expect(toestemming.antwoord(medewerker, id, 'ja')).rejects.toBeInstanceOf(GeenInwoner);
    opslag.bezet = true;
    await expect(toestemming.antwoord(KAREL, id, 'ja')).rejects.toBeInstanceOf(MeldingBezet);
    expect(audit().map(([, handeling]) => handeling)).toEqual(['toestemming geven bezet']);
  });
});
