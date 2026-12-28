import { beforeEach, describe, expect, it } from 'vitest';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { centen } from '../domain/centen.js';
import { GEEN_KEUZES } from '../domain/inkomensbesluit.js';
import type { VastgelegdFeit } from '../domain/inkomensfeit.js';
import { DraagkrachtVeranderd } from './inkomensfouten.js';
import { BijstandBerekenen, type VastTeLeggen } from './bijstand-berekenen.js';
import { BijstandsbesluitVoorbereiden } from './bijstandsbesluit-voorbereiden.js';
import { Bijstandsbesluiten } from './bijstandsbesluiten.js';
import { bijstandsaanvraag, FEITEN_VAN_NORA, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Besluitversie } from './inkomenswerkopslag.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';

// V-I22 Twee aanvragen van dezelfde inwoner in één draagkrachtperiode (R-065, R-067 en R-072 in docs/context/inkomen/regels.md; ADR-0048, aanvulling
// 2026-12-26). Synthetische ID's.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const INES: Inkomensmedewerker = { id: 'u-ines', gemeente: VLIETDORP, rollen: ['inkomensbesluitvormer'] };
const NU = '2027-06-28T10:00:00.000Z';
const [EEN, TWEE] = ['IA-1', 'IA-2'] as const;

let opslag: GeheugenInkomenswerk;
let rekenen: BijstandBerekenen;
let voorbereiden: BijstandsbesluitVoorbereiden;
let besluiten: Bijstandsbesluiten;

const feit = (waarde: object, volgnummer: number, vervangt: number | null = null): VastgelegdFeit =>
  ({
    ...waarde,
    volgnummer,
    geldtVanaf: kalenderdatum('2027-01-01'),
    bekendOp: kalenderdatum('2027-02-22'),
    vervangt,
    herkomst: 'medewerker',
    vastgelegdOp: NU,
  }) as VastgelegdFeit;
/** Het inkomen van V-I3, en de eigen bijdrage van deze aanvraag. */
const feiten = (bijdrage: number, inkomen = 180_000) => [
  ...FEITEN_VAN_NORA,
  feit({ soort: 'eigen bijdrage', bedrag: bijdrage }, 4),
  feit({ soort: 'inkomen', bedrag: inkomen }, 5, 1),
];

beforeEach(() => {
  opslag = new GeheugenInkomenswerk();
  rekenen = new BijstandBerekenen(opslag, () => NU);
  voorbereiden = new BijstandsbesluitVoorbereiden(opslag, () => NU);
  besluiten = new Bijstandsbesluiten(
    opslag,
    new GeheugenInhoudsopslag(),
    () => NU,
    'proefversie',
    () => 'IB-1',
  );
  opslag.aanvragen = [
    { gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag(EEN) },
    {
      gemeente: 'vlietdorp',
      aanvraag: bijstandsaanvraag(TWEE, { datumVanOntvangst: kalenderdatum('2027-06-14') }),
    },
  ];
  const ja = { antwoord: 'ja', toelichting: '' } as const;
  const beoordeling = { ...LEGE_BEOORDELING, kosten: ja, noodzaak: ja, omstandigheden: ja };
  const vast = { tijdstip: NU, actor: 'u-ivo' };
  const toewijzing = { nummer: 1, consulent: 'u-ivo', reden: null, toelichting: null, actor: 'u-tessa', tijdstip: NU };
  opslag.toewijzingen = [EEN, TWEE].map((aanvraag) => ({ aanvraag, ...toewijzing }));
  opslag.oppakkingen = [EEN, TWEE].map((aanvraag) => ({ aanvraag, nummer: 1 }));
  opslag.beoordelingen = [EEN, TWEE].map((aanvraag) => ({ aanvraag, versie: 1, beoordeling, ...vast }));
  opslag.feiten = { [EEN]: feiten(10_500), [TWEE]: feiten(42_400) };
});

const legVast = (id: string, bijstand: number, anders: Partial<VastTeLeggen> = {}) =>
  rekenen.legVast(IVO, id, {
    andereKosten: [],
    eerdereKosten: null,
    verlaging: null,
    gezien: 0,
    bijstand: centen(bijstand),
    ...anders,
  });
/** Biedt aan wat er nu uit de berekening volgt, en geeft wat de besluitvormer ziet. */
async function biedAan(id: string): Promise<Besluitversie> {
  const { versie, rustOp } = await voorbereiden.inzien(IVO, id);
  const keuzes = { ...GEEN_KEUZES, motivering: 'Synthetische motivering' };
  const na = await voorbereiden.slaOp(IVO, id, { gezien: versie, rustOp, keuzes, aanbieden: true });
  return { volgnummer: 1, versie: na.versie };
}
async function besluit(id: string, bijstand: number, anders: Partial<VastTeLeggen> = {}) {
  await legVast(id, bijstand, anders);
  await besluiten.stelVast(INES, id, await biedAan(id));
}
const verbruikt = () => opslag.draagkracht.map((d) => [d.aanvraag, d.vaststelling?.bedrag ?? null, d.eigenKosten]);

describe('V-I22: twee aanvragen in één draagkrachtperiode', () => {
  it('de eerste wordt afgewezen en verbruikt € 105,00; de tweede rekent met wat er over is', async () => {
    await legVast(EEN, 0);
    expect(opslag.draagkracht).toEqual([]);
    await besluiten.stelVast(INES, EEN, await biedAan(EEN));
    expect(verbruikt()).toEqual([[EEN, 37_404, 10_500]]);
    // Het eigen verbruik maakt de berekening onder een vastgesteld besluit niet verouderd.
    expect(await rekenen.inzien(IVO, EEN)).toMatchObject({ verouderd: false, draagkrachtNu: null, eerderVerbruik: [] });

    await besluit(TWEE, 15_496);
    expect(verbruikt()).toEqual([
      [EEN, 37_404, 10_500],
      [TWEE, null, 26_904],
    ]);
    // Een derde aanvraag vindt niets meer over.
    const DRIE = 'IA-3';
    opslag.aanvragen.push({
      gemeente: 'vlietdorp',
      aanvraag: bijstandsaanvraag(DRIE, { datumVanOntvangst: kalenderdatum('2027-06-28') }),
    });
    opslag.toewijzingen.push({ ...opslag.toewijzingen[0]!, aanvraag: DRIE });
    opslag.oppakkingen.push({ aanvraag: DRIE, nummer: 1 });
    opslag.beoordelingen.push({ ...opslag.beoordelingen[0]!, aanvraag: DRIE });
    opslag.feiten[DRIE] = feiten(42_400);
    expect(await legVast(DRIE, 42_400)).toMatchObject({ berekening: { draagkrachtNogOver: 0 } });
  });

  it('is er intussen draagkracht verbruikt, dan is er geen tweede besluit en ziet Ivo wat er over is', async () => {
    await legVast(TWEE, 4_996);
    const gezien = await biedAan(TWEE);
    await besluit(EEN, 0);

    const weigering = besluiten.stelVast(INES, TWEE, gezien);
    await expect(weigering).rejects.toEqual(new DraagkrachtVeranderd(centen(26_904)));
    await expect(weigering).rejects.not.toHaveProperty('message', expect.stringContaining(EEN) as string);
    expect(opslag.audit.at(-1)?.regel).toMatchObject({ handeling: 'vaststellen geweigerd', objectId: TWEE });
    expect(opslag.besluiten.map((b) => b.aanvraag)).toEqual([EEN]);
    expect(await voorbereiden.inzien(IVO, TWEE)).toMatchObject({
      stand: 'concept',
      veranderd: true,
      draagkrachtNu: 26_904,
      voorstel: { soort: 'geen', reden: 'berekening verouderd' },
    });
    expect(await rekenen.inzien(IVO, TWEE)).toMatchObject({ verouderd: true, draagkrachtNu: 26_904 });

    // Opnieuw rekenen en aanbieden: dan kan het wel.
    await besluit(TWEE, 15_496, { gezien: 1 });
    expect(verbruikt().at(-1)).toEqual([TWEE, null, 26_904]);
  });

  it('andere bijzondere kosten verbruiken ook, en tellen bij een volgende aanvraag nog steeds', async () => {
    const andereKosten = [{ bedrag: centen(5_000), herkomst: 'Synthetische nota' }];
    await besluit(EEN, 0, { andereKosten });
    expect(await legVast(TWEE, 20_496)).toMatchObject({
      berekening: { lopend: { verbruikt: 15_500 }, draagkrachtNogOver: 21_904 },
      eerderVerbruik: [
        { aanvraag: EEN, bedrag: 10_500, herkomst: null },
        { aanvraag: EEN, bedrag: 5_000, herkomst: 'Synthetische nota' },
      ],
    });
  });

  it('R-073: is de andere aanvraag vernietigd, dan telt haar verbruik mee en valt er niets van te tonen', async () => {
    await besluit(EEN, 0);
    opslag.vernietigd.add(EEN);
    opslag.audit = [];
    expect(await legVast(TWEE, 15_496)).toMatchObject({
      berekening: { lopend: { verbruikt: 10_500 }, draagkrachtNogOver: 26_904 },
      eerderVerbruik: [],
    });
    expect(JSON.stringify(opslag.audit)).not.toContain(EEN);
  });

  it('R-072: ligt de andere aanvraag niet bij hem, dan ziet Ivo alleen het totaal', async () => {
    await besluit(EEN, 0);
    opslag.toewijzingen.push({ ...opslag.toewijzingen[0]!, nummer: 2, consulent: 'u-imre' });
    opslag.audit = [];
    const na = await legVast(TWEE, 15_496);
    expect(na).toMatchObject({ berekening: { lopend: { verbruikt: 10_500 } }, eerderVerbruik: [] });
    expect(JSON.stringify(na)).not.toContain(EEN);
    expect(JSON.stringify(opslag.audit)).not.toContain(EEN);

    // Ligt ze wel bij hem, dan staat ook dat in de audit.
    opslag.toewijzingen.push({ ...opslag.toewijzingen[0]!, nummer: 3 });
    expect((await rekenen.inzien(IVO, TWEE)).eerderVerbruik).toMatchObject([{ aanvraag: EEN }]);
    expect(opslag.audit.map(({ regel: r }) => [r.handeling, r.objecttype, r.objectId]).slice(-2)).toEqual([
      ['raadplegen', 'inkomensdraagkracht', EEN],
      ['raadplegen', 'inkomensberekening', TWEE],
    ]);
  });

  it('een lagere draagkracht op verzoek geldt vanaf dat besluit, met de reden erbij', async () => {
    await besluit(EEN, 0);
    opslag.feiten[TWEE] = feiten(42_400, 175_766);
    await besluit(TWEE, 40_900, { verlaging: 'Synthetisch verzoek' });
    expect(opslag.draagkracht.at(-1)).toMatchObject({
      vaststelling: { volgnummer: 2, bedrag: 12_000, reden: 'Synthetisch verzoek' },
      eigenKosten: 1_500,
    });
    expect(JSON.stringify(opslag.audit)).not.toMatch(/12000|Synthetisch verzoek/);
  });

  it('een afwijzing zonder berekening verbruikt niets', async () => {
    const nee = { antwoord: 'nee', toelichting: '' } as const;
    opslag.beoordelingen[0]!.beoordeling = { ...LEGE_BEOORDELING, kosten: nee };
    await besluiten.stelVast(INES, EEN, await biedAan(EEN));
    expect(opslag.besluiten).toHaveLength(1);
    expect(opslag.draagkracht).toEqual([]);
  });
});
