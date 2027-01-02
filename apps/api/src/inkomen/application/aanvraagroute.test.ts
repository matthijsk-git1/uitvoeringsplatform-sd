import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { alsBrpPersoon } from '../../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../../personen/adapters/testinwoners.js';
import type { BrpPersoon } from '../../personen/application/brp.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { centen } from '../domain/centen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { type Aanvraaginvoer, BijstandAanvragen, BijstandsaanvraagGeweigerd } from './bijstand-aanvragen.js';
import { EIGEN_BIJSTANDSAANVRAAG_VELDEN, EigenBijstandsaanvragen } from './eigen-bijstandsaanvragen.js';
import { GeheugenInkomensopslag } from './geheugen-inkomensopslag.testhulp.js';

// R-060 tot en met R-062 en R-072 (docs/context/inkomen/regels.md): aanvragen en de eigen aanvraag terugzien. Karolien (38) speelt Nora uit V-I1.
// Het rekeningnummer is het voorbeeld uit het register (B-104).
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const inwoner = (account: 'karolien' | 'karel', rollen: readonly string[] = ['inwoner']): Inwoner => ({
  id: `sub-${account}`,
  gemeente: VLIETDORP,
  rollen,
  bsn: parseBsn(TESTINWONERS[account].bsn),
});
const KAROLIEN = inwoner('karolien');
const KAREL = inwoner('karel');
const INVOER: Aanvraaginvoer = {
  leefvorm: 'alleen',
  inkomensmaand: kalenderdatum('2027-01-01'),
  maandinkomen: centen(144_805),
  getoondeGrens: centen(826_500),
  vermogen: null,
  rekeningnummer: 'nl91 abna 0417 1643 00',
  instemmingPortaal: true,
};

let nu: string;
let opslag: GeheugenInkomensopslag;
let brp: Map<string, BrpPersoon>;
let aanvragen: BijstandAanvragen;
let eigen: EigenBijstandsaanvragen;

beforeEach(() => {
  let teller = 0;
  nu = '2027-02-08T09:15:00.000Z';
  opslag = new GeheugenInkomensopslag();
  brp = new Map(
    [TESTINWONERS.karolien, TESTINWONERS.karel].map((p) => [String(p.bsn), alsBrpPersoon(p)] as [string, BrpPersoon]),
  );
  aanvragen = new BijstandAanvragen(
    opslag,
    { bevraag: async (_, bsn) => brp.get(bsn) },
    () => nu,
    () => String((teller += 1)),
  );
  eigen = new EigenBijstandsaanvragen(opslag, () => nu);
});

/** De regels over een aanvraag of de aanvrager; het koppelen heeft eigen tests. */
const audit = () =>
  opslag.audit
    .map(({ regel }) => regel)
    .filter((r) => r.objecttype !== 'persoon')
    .map((r) => [r.actortype, r.handeling, r.objecttype, r.objectId, r.doel]);
const PERSOON = () => opslag.personen[0]?.id ?? '';

describe('het formulier (R-060)', () => {
  it('geeft de maand en de vermogensgrens die nu gelden', async () => {
    expect(await aanvragen.formulier(KAROLIEN)).toEqual({
      inkomensmaand: '2027-01-01',
      vermogensgrens: 826_500,
      vermogensgrensMetPartner: 1_653_000,
    });
    expect(opslag.audit).toEqual([]);
  });

  it.each([
    ['zonder team', () => (opslag.team = undefined)],
    ['zonder vermogensgrens', () => (opslag.normen = [])],
    ['op een dag waarvoor geen grens bekend is (V-I19)', () => (nu = '2027-07-01T09:00:00.000Z')],
  ])('%s kan aanvragen niet', async (_, zet) => {
    zet();
    expect(await aanvragen.formulier(KAROLIEN)).toBeNull();
    await expect(aanvragen.vraagAan(KAROLIEN, INVOER)).rejects.toEqual(
      new BijstandsaanvraagGeweigerd('gemeente niet ingesteld'),
    );
    expect(opslag.aanvragen).toEqual([]);
    expect(audit()).toEqual([
      ['inlog', 'aanvragen geweigerd', 'inkomensaanvrager', 'sub-karolien', 'bijstand aanvragen'],
    ]);
  });
});

describe('aanvragen (R-060)', () => {
  it('V-I1: de aanvraag, de feiten en het rekeningnummer ontstaan samen, met een bevestiging', async () => {
    const { id, zaaknummer, ontvangstbevestiging } = await aanvragen.vraagAan(KAROLIEN, INVOER);
    expect(ontvangstbevestiging).toMatchObject({
      datumVanOntvangst: '2027-02-08',
      beslissing: { einddatum: '2027-04-05' },
      behandeling: null,
    });
    expect(zaaknummer).toMatch(/^\d{4}-\d{6}$/);
    expect(opslag.aanvragen).toEqual([
      {
        id,
        team: 'team-inkomen',
        ontvangenOp: nu,
        datumVanOntvangst: '2027-02-08',
        persoon: PERSOON(),
        grond: 'geen bestaande persoon met dit BSN',
        koppelherkomst: expect.any(String),
        partner: null,
        buitenDeRoute: [],
        instemmingPortaalOp: nu,
        weg: 'portaal',
        kantoor: null,
        ingevoerdDoor: null,
        inzending: undefined,
      },
    ]);
    const vastlegging = { aanvraag: id, herkomst: 'inwoner', door: PERSOON(), op: nu };
    expect(opslag.feiten.map((f) => [f.vastlegging, f.feit.volgnummer, f.feit.soort])).toEqual([
      [vastlegging, 1, 'inkomen'],
      [vastlegging, 2, 'vermogen'],
      [vastlegging, 3, 'leefvorm'],
    ]);
    expect(opslag.rekeningen).toEqual([{ vastlegging, volgnummer: 1, nummer: 'NL91ABNA0417164300' }]);
    expect(audit()).toEqual([['persoon', 'aanvragen', 'inkomensaanvraag', id, 'bijstand aanvragen']]);
  });

  it('V-I16: wie samenwoont, wordt niet afgewezen; de medewerker ziet de reden en de inwoner niet', async () => {
    const antwoord = await aanvragen.vraagAan(KAROLIEN, { ...INVOER, leefvorm: 'met partner' });
    expect(opslag.aanvragen[0]?.buitenDeRoute).toEqual(['niet alleenstaand']);
    expect(antwoord.ontvangstbevestiging.behandeling?.uitleg).toContain('Een medewerker');
    expect(antwoord.ontvangstbevestiging.beslissing.einddatum).toBe('2027-04-05');
    expect(JSON.stringify([antwoord, await eigen.inzien(KAROLIEN, antwoord.id)])).not.toContain('alleenstaand');
  });

  it('de leeftijd komt uit de BRP en niet van de inwoner (R-062)', async () => {
    const gegevens = brp.get(KAROLIEN.bsn)!;
    brp.set(KAROLIEN.bsn, { ...gegevens, geboortedatum: '2008-01-01' });
    await aanvragen.vraagAan(KAROLIEN, INVOER);
    expect(opslag.aanvragen[0]?.buitenDeRoute).toEqual(['jonger dan 21']);
  });

  it('de dag van ontvangst is de dag in Nederland', async () => {
    nu = '2027-02-08T23:30:00.000Z';
    const { ontvangstbevestiging } = await aanvragen.vraagAan(KAROLIEN, INVOER);
    expect(ontvangstbevestiging.datumVanOntvangst).toBe('2027-02-09');
  });

  it.each<[string, Partial<Aanvraaginvoer>]>([
    ['geen geldig rekeningnummer', { rekeningnummer: 'NL91ABNA0417164301' }],
    ['andere maand', { inkomensmaand: kalenderdatum('2026-12-01') }],
    ['grens gewijzigd', { getoondeGrens: centen(800_000) }],
    ['vermogen niet boven de grens', { vermogen: centen(826_500) }],
  ])('%s: er ontstaat niets, en de melding noemt niet wat er is ingevuld', async (reden, over) => {
    const fout: unknown = await aanvragen.vraagAan(KAROLIEN, { ...INVOER, ...over }).catch((f: unknown) => f);
    expect(fout).toBeInstanceOf(BijstandsaanvraagGeweigerd);
    expect((fout as BijstandsaanvraagGeweigerd).reden).toBe(reden);
    expect((fout as Error).message).not.toMatch(/\d/);
    expect([opslag.aanvragen, opslag.personen, opslag.feiten]).toEqual([[], [], []]);
    expect(audit()).toHaveLength(1);
  });

  it('dezelfde inzending nog een keer geeft hetzelfde antwoord, ook bij een botsing (ADR-0046)', async () => {
    const invoer = { ...INVOER, inzending: '6f8b7f0a-0000-4000-8000-000000000001' };
    const eerste = await aanvragen.vraagAan(KAROLIEN, invoer);
    nu = '2027-02-20T09:00:00.000Z';
    expect(await aanvragen.vraagAan(KAROLIEN, invoer)).toEqual(eerste);
    opslag.zietInzendingenPasNaBotsing = true;
    expect(await aanvragen.vraagAan(KAROLIEN, { ...invoer, rekeningnummer: 'NL91ABNA0417164300' })).toEqual(eerste);
    expect(opslag.aanvragen).toHaveLength(1);
    expect(audit().map(([, handeling]) => handeling)).toEqual([
      'aanvragen',
      'aanvragen herhaald',
      'aanvragen herhaald',
    ]);
  });

  it.each<[string, Partial<Aanvraaginvoer>]>([
    ['een ander inkomen', { maandinkomen: centen(1) }],
    ['een andere rekening', { rekeningnummer: 'NO9386011117947' }],
    ['geen instemming', { instemmingPortaal: false }],
  ])('dezelfde sleutel met %s wordt geweigerd', async (_, over) => {
    const invoer = { ...INVOER, inzending: '6f8b7f0a-0000-4000-8000-000000000002' };
    const { id } = await aanvragen.vraagAan(KAROLIEN, invoer);
    await expect(aanvragen.vraagAan(KAROLIEN, { ...invoer, ...over })).rejects.toBeInstanceOf(InzendingAlOntvangen);
    expect(audit().at(-1)).toEqual(['persoon', 'aanvragen geweigerd', 'inkomensaanvraag', id, 'bijstand aanvragen']);
  });

  it('de sleutel van een ander wordt geweigerd, en de audit noemt diens aanvraag niet', async () => {
    const invoer = { ...INVOER, inzending: '6f8b7f0a-0000-4000-8000-000000000003' };
    await aanvragen.vraagAan(KAROLIEN, invoer);
    await expect(aanvragen.vraagAan(KAREL, invoer)).rejects.toBeInstanceOf(InzendingAlOntvangen);
    expect(audit().at(-1)).toEqual([
      'inlog',
      'aanvragen geweigerd',
      'inkomensaanvrager',
      'sub-karel',
      'bijstand aanvragen',
    ]);
  });

  it('blijft een lock te lang bezet, dan ontstaat er niets behalve de auditregel (ADR-0033)', async () => {
    opslag.bezet = true;
    await expect(aanvragen.vraagAan(KAROLIEN, INVOER)).rejects.toBeInstanceOf(MeldingBezet);
    expect(opslag.aanvragen).toEqual([]);
    expect(audit().map(([, handeling]) => handeling)).toEqual(['aanvragen bezet']);
  });
});

describe('de eigen aanvragen (R-072)', () => {
  it('de inwoner ziet de lijst, nieuwste eerst, en wat hij zelf invulde', async () => {
    const eerste = await aanvragen.vraagAan(KAROLIEN, INVOER);
    const tweede = await aanvragen.vraagAan(KAROLIEN, { ...INVOER, vermogen: centen(900_000) });
    expect((await eigen.bekijk(KAROLIEN)).map((a) => a.id)).toEqual([tweede.id, eerste.id]);
    const detail = await eigen.inzien(KAROLIEN, tweede.id);
    expect(detail).toEqual({
      id: tweede.id,
      zaaknummer: tweede.zaaknummer,
      weg: 'portaal',
      datumVanOntvangst: '2027-02-08',
      beslissing: { einddatum: '2027-04-05', uitleg: expect.stringContaining('5 april 2027'), staatStil: false },
      behandeling: null,
      leefvorm: 'alleen',
      maandinkomen: 144_805,
      inkomensmaand: '2027-01-01',
      getoondeGrens: 826_500,
      vermogen: 900_000,
      rekeningnummer: 'NL91ABNA0417164300',
      instemmingPortaal: true,
      kanNogInstemmen: false,
      documenten: [],
      aanvulling: null,
      beslotenOp: null,
      stukkenNaBesluit: null,
      besluiten: [],
    });
    expect(Object.keys(detail).sort()).toEqual([...EIGEN_BIJSTANDSAANVRAAG_VELDEN].sort());
    expect(audit().filter(([, handeling]) => handeling === 'raadplegen')).toHaveLength(3);
  });

  it('de aanvraag van een ander en een nummer dat niet bestaat geven hetzelfde antwoord, met een auditregel', async () => {
    const { id } = await aanvragen.vraagAan(KAROLIEN, INVOER);
    expect(await eigen.bekijk(KAREL)).toEqual([]);
    for (const nummer of [id, 'IA-bestaat-niet']) {
      await expect(eigen.inzien(KAREL, nummer)).rejects.toEqual(new InkomensaanvraagNietGevonden());
      expect(audit().at(-1)).toEqual([
        'inlog',
        'raadplegen geweigerd',
        'inkomensaanvraag',
        nummer,
        'bijstand zaak volgen',
      ]);
    }
  });

  it('zonder de rol inwoner kan niets, ook niet voor een medewerker van Inkomen', async () => {
    const ivo = inwoner('karel', ['inkomensconsulent']);
    await expect(aanvragen.formulier(ivo)).rejects.toBeInstanceOf(GeenInwoner);
    await expect(aanvragen.vraagAan(ivo, INVOER)).rejects.toBeInstanceOf(GeenInwoner);
    await expect(eigen.bekijk(ivo)).rejects.toBeInstanceOf(GeenInwoner);
    await expect(eigen.inzien(ivo, 'IA-1')).rejects.toBeInstanceOf(GeenInwoner);
  });

  it('geen bedrag, rekeningnummer of BSN in de audit, en elk objecttype van dit domein begint met inkomen (ADR-0050)', async () => {
    await aanvragen.vraagAan(KAROLIEN, { ...INVOER, vermogen: centen(900_000) });
    await eigen.bekijk(KAROLIEN);
    await expect(aanvragen.vraagAan(KAREL, { ...INVOER, rekeningnummer: 'x' })).rejects.toThrow();
    const alles = JSON.stringify(opslag.audit);
    for (const geheim of ['144805', '900000', '826500', 'ABNA', KAROLIEN.bsn]) expect(alles).not.toContain(geheim);
    for (const { regel } of opslag.audit) {
      expect(regel.objecttype === 'persoon' ? regel.actor : regel.objecttype).toMatch(/^(inkomen|koppelen$)/);
    }
  });
});
