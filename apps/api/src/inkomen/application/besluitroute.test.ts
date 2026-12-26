import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Beoordeling, LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { centen } from '../domain/centen.js';
import { type Besluitkeuzes, GEEN_KEUZES } from '../domain/inkomensbesluit.js';
import type { VastgelegdFeit } from '../domain/inkomensfeit.js';
import { rij } from '../domain/parameters.testhulp.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './bijstand-beoordelen.js';
import { BijstandBerekenen } from './bijstand-berekenen.js';
import {
  BESLUIT_VOORBEREIDEN_VELDEN,
  BijstandsbesluitVoorbereiden,
  InkomensbesluitOnvolledig,
  type OpTeSlaan,
} from './bijstandsbesluit-voorbereiden.js';
import { bijstandsaanvraag, FEITEN_VAN_NORA, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';

// R-068 Het besluit voorbereiden en aanbieden (docs/context/inkomen/regels.md; ADR-0047). Synthetische ID's.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const BEOORDELEN = 'bijstand beoordelen';
const NU = '2027-02-22T10:00:00.000Z';
const RUST_OP = { beoordeling: 1, berekening: 1, feit: 5 };

let opslag: GeheugenInkomenswerk;
let voorbereiden: BijstandsbesluitVoorbereiden;

const ja = { antwoord: 'ja', toelichting: '' } as const;
const ALLES_JA: Beoordeling = { ...LEGE_BEOORDELING, kosten: ja, noodzaak: ja, omstandigheden: ja };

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

/** V-I3 of V-I4: IA-1 ligt bij Ivo, elke vraag is ja, en de berekening met dit inkomen is vastgelegd. */
async function klaarVoorEenBesluit(inkomen: number, bijstand: number): Promise<void> {
  opslag.beoordelingen = [{ aanvraag: 'IA-1', versie: 1, beoordeling: ALLES_JA, tijdstip: NU, actor: 'u-ivo' }];
  opslag.feiten['IA-1'] = [
    ...FEITEN_VAN_NORA,
    feit({ soort: 'eigen bijdrage', bedrag: 42_400 }, 4),
    feit({ soort: 'inkomen', bedrag: inkomen }, 5, 1),
  ];
  await new BijstandBerekenen(opslag, () => NU).legVast(IVO, 'IA-1', {
    andereKosten: [],
    eerdereKosten: null,
    gezien: 0,
    bijstand: centen(bijstand),
  });
  opslag.audit = [];
}

beforeEach(async () => {
  opslag = new GeheugenInkomenswerk();
  voorbereiden = new BijstandsbesluitVoorbereiden(opslag, () => NU);
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1') }];
  opslag.toewijzingen = [
    { aanvraag: 'IA-1', nummer: 1, consulent: 'u-ivo', reden: null, toelichting: null, actor: 'u-tessa', tijdstip: NU },
  ];
  opslag.oppakkingen = [{ aanvraag: 'IA-1', nummer: 1 }];
  await klaarVoorEenBesluit(180_000, 4_996);
});

const MOTIVERING = 'De kosten zijn aangetoond met het besluit van de Raad.';
const op = (anders: Partial<OpTeSlaan> = {}, keuzes: Partial<Besluitkeuzes> = {}): OpTeSlaan => ({
  gezien: 0,
  rustOp: RUST_OP,
  keuzes: { ...GEEN_KEUZES, motivering: MOTIVERING, ...keuzes },
  aanbieden: false,
  ...anders,
});
const audit = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);
const geweigerd = (reden: InkomensstandPastNiet['reden']) => new InkomensstandPastNiet(reden);

describe('voorbereiden en aanbieden (R-068)', () => {
  it('V-I3: het voorstel volgt uit de berekening; opslaan en aanbieden zijn elk een versie', async () => {
    const eerst = await voorbereiden.inzien(IVO, 'IA-1');
    expect(Object.keys(eerst).sort()).toEqual([...BESLUIT_VOORBEREIDEN_VELDEN].sort());
    expect(eerst).toMatchObject({
      stand: 'geen concept',
      versie: 0,
      voorstel: { soort: 'toekenning', bedrag: 4_996 },
      rustOp: RUST_OP,
      ontbreekt: ['motivering'],
      tekst: null,
      ingesteld: true,
      eerstLatenReageren: false,
    });

    // Een concept mag nog zonder motivering.
    expect(await voorbereiden.slaOp(IVO, 'IA-1', op({}, { motivering: '' }))).toMatchObject({
      stand: 'concept',
      versie: 1,
      ontbreekt: ['motivering'],
    });
    const na = await voorbereiden.slaOp(IVO, 'IA-1', op({ gezien: 1, aanbieden: true }));
    expect(na).toMatchObject({ stand: 'wacht op vaststellen', versie: 2, veranderd: false, motivering: MOTIVERING });
    expect(na.tekst).toMatchObject({
      kern: { soort: 'toekenning', bedrag: 4_996 },
      motivering: MOTIVERING,
      namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Inkomen',
    });
    expect(opslag.concepten.map((c) => [c.versie, c.kern, c.rustOp])).toEqual([
      [1, { soort: 'toekenning', bedrag: 4_996 }, RUST_OP],
      [2, { soort: 'toekenning', bedrag: 4_996 }, RUST_OP],
    ]);
    expect(opslag.aanbiedingen).toMatchObject([{ versie: 2, ondertekening: opslag.ondertekening }]);
    expect(audit()).toEqual([
      ['u-ivo', 'raadplegen', 'inkomensbesluit', 'IA-1', BEOORDELEN],
      ['u-ivo', 'opslaan', 'inkomensbesluit', 'IA-1/1', BEOORDELEN],
      ['u-ivo', 'aanbieden', 'inkomensbesluit', 'IA-1/1', BEOORDELEN],
    ]);
    expect(JSON.stringify(opslag.audit)).not.toMatch(/4996|aangetoond/);
  });

  it('V-I4: een afwijzing wegens draagkracht op een feit van de gemeente vraagt om eerst te laten reageren', async () => {
    opslag.berekeningen = [];
    await klaarVoorEenBesluit(190_000, 0);
    expect(await voorbereiden.slaOp(IVO, 'IA-1', op({ aanbieden: true }))).toMatchObject({
      stand: 'wacht op vaststellen',
      voorstel: { soort: 'afwijzing', grond: 'draagkracht' },
      eerstLatenReageren: true,
    });
    // Met een reden kan de gemeente van haar beleid afwijken (B-007 art. 4:84).
    const afwijking = { bedrag: centen(20_000), reden: 'Onevenredig door schulden' };
    const na = await voorbereiden.slaOp(IVO, 'IA-1', op({ gezien: 1, aanbieden: true }, { afwijking }));
    expect(na.tekst).toMatchObject({
      kern: { soort: 'toekenning', bedrag: 20_000 },
      afwijking: 'Onevenredig door schulden',
    });
  });

  it('een vraag met nee geeft een afwijzing zonder berekening, ook als er eerder is gerekend', async () => {
    const nee = { antwoord: 'nee', toelichting: 'Geen nota' } as const;
    opslag.beoordelingen.push({
      aanvraag: 'IA-1',
      versie: 2,
      beoordeling: { ...LEGE_BEOORDELING, kosten: nee },
      tijdstip: NU,
      actor: 'u-ivo',
    });
    const rustOp = { beoordeling: 2, berekening: null, feit: 5 };
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({
      rustOp,
      voorstel: { soort: 'afwijzing', grond: 'kosten' },
    });
    const na = await voorbereiden.slaOp(IVO, 'IA-1', op({ rustOp }));
    expect(na.tekst).toMatchObject({ kern: { grond: 'kosten' }, berekening: [] });
  });

  it('een nieuw feit na het aanbieden laat de aanbieding vervallen, ook als het bedrag gelijk zou blijven', async () => {
    await voorbereiden.slaOp(IVO, 'IA-1', op({ aanbieden: true }));
    const feiten = opslag.feiten['IA-1'] ?? [];
    // De eigen bijdrage telt pas later; het feit is er wel.
    opslag.feiten['IA-1'] = [...feiten, feit({ soort: 'leefvorm', leefvorm: 'alleen' }, 6)];
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({ stand: 'concept', veranderd: true, tekst: null });
    await expect(voorbereiden.slaOp(IVO, 'IA-1', op({ gezien: 1, aanbieden: true }))).rejects.toEqual(
      geweigerd('onderbouwing veranderd'),
    );
    const rustOp = { ...RUST_OP, feit: 6 };
    expect(await voorbereiden.slaOp(IVO, 'IA-1', op({ gezien: 1, aanbieden: true, rustOp }))).toMatchObject({
      stand: 'wacht op vaststellen',
      veranderd: false,
    });
  });

  it('een gecorrigeerde norm laat haar ook vervallen: eerst opnieuw rekenen', async () => {
    await voorbereiden.slaOp(IVO, 'IA-1', op({ aanbieden: true }));
    opslag.parameters = [
      ...opslag.parameters,
      rij('norm alleenstaande', 145_005, { id: 'correctie', geregistreerdOp: new Date('2027-02-22T11:00:00Z') }),
    ];
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({
      stand: 'concept',
      veranderd: true,
      voorstel: { soort: 'geen', reden: 'berekening verouderd' },
    });
    await expect(voorbereiden.slaOp(IVO, 'IA-1', op({ gezien: 1 }))).rejects.toEqual(geweigerd('berekening verouderd'));
  });

  it('wijzigt de gemeente wie er ondertekent, dan moet het opnieuw worden aangeboden', async () => {
    await voorbereiden.slaOp(IVO, 'IA-1', op({ aanbieden: true }));
    opslag.ondertekening = { ...opslag.ondertekening, functie: 'afdelingshoofd Inkomen' };
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({
      stand: 'concept',
      veranderd: false,
      inrichtingVeranderd: true,
    });
    expect(await voorbereiden.slaOp(IVO, 'IA-1', op({ gezien: 1, aanbieden: true }))).toMatchObject({
      stand: 'wacht op vaststellen',
      inrichtingVeranderd: false,
    });
  });
});

describe('niet op te slaan of aan te bieden', () => {
  it('zonder motivering of zonder ondertekening van de gemeente kan opslaan wel en aanbieden niet', async () => {
    await expect(voorbereiden.slaOp(IVO, 'IA-1', op({ aanbieden: true }, { motivering: ' ' }))).rejects.toEqual(
      new InkomensbesluitOnvolledig(['motivering']),
    );
    opslag.ondertekening = { functie: 'teammanager Inkomen', mandaatbesluit: null };
    await expect(voorbereiden.slaOp(IVO, 'IA-1', op({ aanbieden: true }))).rejects.toEqual(
      new InkomensinvoerGeweigerd('gemeente niet ingesteld'),
    );
    expect(opslag.concepten).toEqual([]);
    expect(audit().at(-1)?.slice(1, 4)).toEqual(['aanbieden geweigerd', 'inkomensbesluit', 'IA-1']);
    expect(await voorbereiden.slaOp(IVO, 'IA-1', op())).toMatchObject({ stand: 'concept', ingesteld: false });
  });

  it('een keuze die niet bij het voorstel past, verandert niets', async () => {
    const afwijking = { bedrag: centen(4_996), reden: 'Onevenredig' };
    await expect(voorbereiden.slaOp(IVO, 'IA-1', op({}, { afwijking }))).rejects.toEqual(
      new InkomensinvoerGeweigerd('afwijkend bedrag past niet'),
    );
    expect(opslag.concepten).toEqual([]);
  });

  it('sloeg een ander scherm op, dan hoort de consulent dat', async () => {
    await voorbereiden.slaOp(IVO, 'IA-1', op());
    await expect(voorbereiden.slaOp(IVO, 'IA-1', op())).rejects.toEqual(geweigerd('besluit veranderd'));
    expect(opslag.concepten).toHaveLength(1);
  });

  it('niet vóór het oppakken, zonder beoordeling, zonder berekening of buiten de route', async () => {
    const { oppakkingen, beoordelingen, berekeningen } = opslag;
    opslag.oppakkingen = [];
    await expect(voorbereiden.slaOp(IVO, 'IA-1', op())).rejects.toEqual(geweigerd('nog niet opgepakt'));
    opslag.oppakkingen = oppakkingen;
    opslag.beoordelingen = [];
    await expect(voorbereiden.slaOp(IVO, 'IA-1', op())).rejects.toEqual(geweigerd('beoordeling niet klaar'));
    opslag.beoordelingen = beoordelingen;
    opslag.berekeningen = [];
    await expect(voorbereiden.slaOp(IVO, 'IA-1', op())).rejects.toEqual(geweigerd('berekening nodig'));
    opslag.berekeningen = berekeningen;
    opslag.aanvragen = [
      { gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1', { buitenDeRoute: ['jonger dan 21'] }) },
    ];
    await expect(voorbereiden.slaOp(IVO, 'IA-1', op())).rejects.toEqual(geweigerd('buiten de route'));
  });

  it('V-I14: niet jouw aanvraag bestaat voor jou niet', async () => {
    for (const ander of [
      { ...IVO, id: 'u-imre' },
      { ...IVO, rollen: ['consulent'] },
      { ...IVO, rollen: ['inkomensbesluitvormer'] },
    ]) {
      await expect(voorbereiden.inzien(ander, 'IA-1')).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
      await expect(voorbereiden.slaOp(ander, 'IA-1', op())).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    }
    expect(opslag.concepten).toEqual([]);
  });
});
