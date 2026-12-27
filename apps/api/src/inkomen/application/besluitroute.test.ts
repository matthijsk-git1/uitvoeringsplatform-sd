import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Beoordeling, LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { centen } from '../domain/centen.js';
import { type Besluitkeuzes, GEEN_KEUZES } from '../domain/inkomensbesluit.js';
import type { VastgelegdFeit } from '../domain/inkomensfeit.js';
import { rij } from '../domain/parameters.testhulp.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BijstandBeoordelen } from './bijstand-beoordelen.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { BijstandBerekenen } from './bijstand-berekenen.js';
import {
  BESLUIT_VOORBEREIDEN_VELDEN,
  BijstandsbesluitVoorbereiden,
  InkomensbesluitOnvolledig,
  type OpTeSlaan,
} from './bijstandsbesluit-voorbereiden.js';
import {
  BIJSTANDSBESLUIT_IN_DE_LIJST_VELDEN,
  BIJSTANDSBESLUIT_TER_VASTSTELLING_VELDEN,
  Bijstandsbesluiten,
} from './bijstandsbesluiten.js';
import { bijstandsaanvraag, FEITEN_VAN_NORA, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import { BijstandAanvullen } from './bijstand-aanvullen.js';
import { BijstandBehandelen } from './bijstand-behandelen.js';
import { BijstandsbesluitVersturen } from './bijstandsbesluit-versturen.js';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { GeenInkomensrol, type Inkomensmedewerker } from './inkomensmedewerker.js';

// R-068 Het besluit voorbereiden en aanbieden (docs/context/inkomen/regels.md; ADR-0047). Synthetische ID's.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const INES: Inkomensmedewerker = { id: 'u-ines', gemeente: VLIETDORP, rollen: ['inkomensbesluitvormer'] };
const BEOORDELEN = 'bijstand beoordelen';
const BESLISSEN = 'inkomensbesluit nemen';
const NU = '2027-02-22T10:00:00.000Z';
const RUST_OP = { beoordeling: 1, berekening: 1, feit: 5 };

let opslag: GeheugenInkomenswerk;
let voorbereiden: BijstandsbesluitVoorbereiden;
let besluiten: Bijstandsbesluiten;
let inhoud: GeheugenInhoudsopslag;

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
    verlaging: null,
    gezien: 0,
    bijstand: centen(bijstand),
  });
  opslag.audit = [];
}

beforeEach(async () => {
  opslag = new GeheugenInkomenswerk();
  voorbereiden = new BijstandsbesluitVoorbereiden(opslag, () => NU);
  inhoud = new GeheugenInhoudsopslag();
  besluiten = new Bijstandsbesluiten(
    opslag,
    inhoud,
    () => NU,
    'proefversie',
    () => 'IB-1',
  );
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1') }];
  opslag.personen = { 'p-nora': { voornamen: 'Nora', achternaam: 'Synthetisch', geboortedatum: '1992-02-09' } };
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
      aan: 'Nora Synthetisch',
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

describe('vaststellen en terugsturen (R-068)', () => {
  const biedAan = (gezien = 0) => voorbereiden.slaOp(IVO, 'IA-1', op({ gezien, aanbieden: true }));

  it('V-I1: Ivo bereidt voor, Ines ziet de brief en de berekening en stelt vast; daarna verandert er niets meer', async () => {
    const aangeboden = await biedAan();
    opslag.audit = [];
    const lijst = await besluiten.lijst(INES);
    expect(lijst).toMatchObject([{ id: 'IA-1', bekendTotEnMet: null }]);
    expect(Object.keys(lijst[0] ?? {}).sort()).toEqual([...BIJSTANDSBESLUIT_IN_DE_LIJST_VELDEN].sort());

    const gelezen = await besluiten.inzien(INES, 'IA-1');
    expect(Object.keys(gelezen).sort()).toEqual([...BIJSTANDSBESLUIT_TER_VASTSTELLING_VELDEN].sort());
    expect(gelezen).toMatchObject({
      versie: 1,
      tekst: aangeboden.tekst,
      beoordeling: ALLES_JA,
      berekening: { bijstand: 4_996 },
      eerstLatenReageren: false,
      kanaal: 'post',
      houdtTegen: null,
    });
    expect(JSON.stringify(gelezen)).not.toMatch(/bsn|rekeningnummer/i);

    const vast = await besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 });
    expect(vast).toEqual({ id: 'IA-1', kenmerk: 'B-2027-000001', dagtekening: '2027-02-22', bezwaarTot: null });
    expect(opslag.besluiten).toMatchObject([
      { volgnummer: 1, versie: 1, actor: 'u-ines', programmaversie: 'proefversie', rol: 'inkomensbesluitvormer' },
    ]);
    expect(audit()).toEqual([
      ['u-ines', 'raadplegen', 'inkomensbesluit', 'IA-1', BESLISSEN],
      ['u-ines', 'raadplegen', 'inkomensbesluit', 'IA-1', BESLISSEN],
      ['u-ines', 'verbruiken', 'inkomensdraagkracht', 'IA-1/1', BESLISSEN],
      ['u-ines', 'vaststellen', 'inkomensbesluit', 'IA-1/1', BESLISSEN],
    ]);
    expect(await besluiten.lijst(INES)).toEqual([]);

    // Een latere correctie van een norm of een andere ondertekening raakt het besluit niet.
    opslag.parameters = [
      ...opslag.parameters,
      rij('norm alleenstaande', 145_005, { id: 'correctie', geregistreerdOp: new Date('2027-02-23T09:00:00Z') }),
    ];
    opslag.ondertekening = { ...opslag.ondertekening, functie: 'afdelingshoofd Inkomen' };
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({
      stand: 'vastgesteld, nog te versturen',
      bekendmaking: null,
      veranderd: false,
      inrichtingVeranderd: false,
      tekst: { ...aangeboden.tekst, kenmerk: 'B-2027-000001', dagtekening: '2027-02-22' },
    });
  });

  it('na het besluit weigert elke wijziging van waar het op rust', async () => {
    await biedAan();
    await besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 });
    const vast = geweigerd('besluit vastgesteld');
    await expect(voorbereiden.slaOp(IVO, 'IA-1', op({ gezien: 1 }))).rejects.toEqual(vast);
    await expect(new BijstandBeoordelen(opslag, () => NU).slaOp(IVO, 'IA-1', 1, ALLES_JA)).rejects.toEqual(vast);
    const rekenen = new BijstandBerekenen(opslag, () => NU);
    const opnieuw = { andereKosten: [], eerdereKosten: null, verlaging: null, gezien: 1, bijstand: centen(4_996) };
    await expect(rekenen.legVast(IVO, 'IA-1', opnieuw)).rejects.toEqual(vast);
    const aanvullen = new BijstandAanvullen(
      opslag,
      () => NU,
      () => 'IB-1',
    );
    const vraag = { stukken: ['bewijs van inkomen'], uiterlijk: kalenderdatum('2027-03-08') } as const;
    await expect(aanvullen.vraag(IVO, 'IA-1', vraag)).rejects.toEqual(vast);
    await expect(besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 })).rejects.toEqual(vast);
    await expect(besluiten.stuurTerug(INES, 'IA-1', { volgnummer: 1, versie: 1 }, 'Toch niet')).rejects.toEqual(vast);
    expect(opslag.besluiten).toHaveLength(1);
  });

  it('terugsturen: de consulent ziet waarom, past aan en biedt opnieuw aan', async () => {
    await biedAan();
    await expect(besluiten.stuurTerug(INES, 'IA-1', { volgnummer: 1, versie: 1 }, ' ')).rejects.toEqual(
      new InkomensinvoerGeweigerd('geen reden'),
    );
    expect(await besluiten.stuurTerug(INES, 'IA-1', { volgnummer: 1, versie: 1 }, ' De nota ontbreekt ')).toEqual({
      id: 'IA-1',
    });
    expect(await besluiten.lijst(INES)).toEqual([]);
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({
      stand: 'teruggestuurd',
      teruggestuurd: { reden: 'De nota ontbreekt', op: NU },
    });
    await expect(besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 })).rejects.toEqual(
      geweigerd('teruggestuurd'),
    );
    expect(JSON.stringify(opslag.audit)).not.toMatch(/nota/);

    expect(await biedAan(1)).toMatchObject({ stand: 'wacht op vaststellen', versie: 2, teruggestuurd: null });
    // Wie nog naar de vorige versie kijkt, stelt de nieuwe niet vast.
    await expect(besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 })).rejects.toEqual(
      geweigerd('besluit veranderd'),
    );
    expect(await besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 2 })).toMatchObject({
      kenmerk: 'B-2027-000001',
    });
  });

  it('de werkvoorraad en de aanvraag noemen de stand van het besluit; wat bekendgemaakt is, staat onderaan', async () => {
    const zaken = new BijstandBehandelen(opslag, inhoud, () => NU);
    const standen = async () => (await zaken.werkvoorraad(IVO)).map((r) => [r.id, r.besluit]);
    opslag.aanvragen.push({
      gemeente: 'vlietdorp',
      aanvraag: bijstandsaanvraag('IA-2', { datumVanOntvangst: kalenderdatum('2027-02-15') }),
    });
    opslag.toewijzingen = opslag.toewijzingen.flatMap((t) => [t, { ...t, aanvraag: 'IA-2' }]);
    opslag.feiten['IA-2'] = FEITEN_VAN_NORA;
    expect(await standen()).toEqual([
      ['IA-1', 'geen concept'],
      ['IA-2', 'geen concept'],
    ]);
    await biedAan();
    await besluiten.stuurTerug(INES, 'IA-1', { volgnummer: 1, versie: 1 }, 'De nota ontbreekt');
    expect((await standen())[0]).toEqual(['IA-1', 'teruggestuurd']);
    expect((await zaken.inzien(IVO, 'IA-1')).besluit).toBe('teruggestuurd');
    await biedAan(1);
    await besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 2 });
    expect((await standen())[0]).toEqual(['IA-1', 'vastgesteld, nog te versturen']);
    await new BijstandsbesluitVersturen(opslag, () => NU, randomUUID).legVerzendingVast(IVO, 'IA-1', '2027-02-22');
    expect(await standen()).toEqual([
      ['IA-2', 'geen concept'],
      ['IA-1', 'bekendgemaakt'],
    ]);
  });

  it.each([
    ['een nieuw feit', 'onderbouwing veranderd'],
    ['een andere ondertekening', 'inrichting veranderd'],
    ['een nieuwe versie die nog niet is aangeboden', 'besluit veranderd'],
  ] as const)('%s na het aanbieden: geen besluit, en Ines ziet het niet meer', async (wat, reden) => {
    await biedAan();
    if (reden === 'onderbouwing veranderd') {
      opslag.feiten['IA-1'] = [...(opslag.feiten['IA-1'] ?? []), feit({ soort: 'leefvorm', leefvorm: 'alleen' }, 6)];
    } else if (reden === 'inrichting veranderd') {
      opslag.ondertekening = { ...opslag.ondertekening, mandaatbesluit: 'Mandaatbesluit Inkomen 2028' };
    } else {
      await voorbereiden.slaOp(IVO, 'IA-1', op({ gezien: 1 }));
    }
    await expect(besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 }), wat).rejects.toEqual(geweigerd(reden));
    await expect(besluiten.inzien(INES, 'IA-1')).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    expect(await besluiten.lijst(INES)).toEqual([]);
    expect(opslag.besluiten).toEqual([]);
  });

  it('wie voorbereidde, stelt niet vast en stuurt niet terug, ook niet met beide rollen', async () => {
    await biedAan();
    const ivoMetBeide = { ...IVO, rollen: ['inkomensconsulent', 'inkomensbesluitvormer'] };
    const eigen = new InkomensinvoerGeweigerd('eigen zaak');
    expect(await besluiten.inzien(ivoMetBeide, 'IA-1')).toMatchObject({ houdtTegen: 'eigen zaak' });
    await expect(besluiten.stelVast(ivoMetBeide, 'IA-1', { volgnummer: 1, versie: 1 })).rejects.toEqual(eigen);
    await expect(besluiten.stuurTerug(ivoMetBeide, 'IA-1', { volgnummer: 1, versie: 1 }, 'Reden')).rejects.toEqual(
      eigen,
    );
    expect(audit().at(-1)).toEqual(['u-ivo', 'terugsturen geweigerd', 'inkomensbesluit', 'IA-1', BESLISSEN]);
    // Ook wie alleen een feit vastlegde of beoordeelde, bereidde voor.
    opslag.beoordelingen = opslag.beoordelingen.map((b) => ({ ...b, actor: 'u-ines' }));
    await expect(besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 })).rejects.toEqual(eigen);
  });

  it('de besluitvormer opent een stuk zolang het besluit bij hem ligt, met een auditregel op het document (R-072)', async () => {
    const PDF = new TextEncoder().encode('%PDF-1.7 synthetisch');
    const bewaard = await inhoud.bewaar(VLIETDORP, PDF);
    opslag.documenten = [
      {
        id: 'ID-1',
        aanvraag: 'IA-1',
        soort: 'besluit van de Raad',
        mediatype: 'application/pdf',
        grootte: bewaard.grootte,
        sha256: bewaard.sha256,
        objectsleutel: bewaard.sleutel,
        objectversie: bewaard.versie,
        door: 'p-nora',
        herkomst: 'inwoner',
        toegevoegdOp: '2027-02-08T09:20:00.000Z',
      },
    ];
    const nietGevonden = () =>
      expect(besluiten.haalDocument(INES, 'IA-1', 'ID-1')).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    await nietGevonden();
    await biedAan();
    expect(await besluiten.haalDocument(INES, 'IA-1', 'ID-1')).toMatchObject({ id: 'ID-1', inhoud: PDF });
    expect(audit().at(-1)).toEqual(['u-ines', 'raadplegen', 'inkomensdocument', 'ID-1', BESLISSEN]);
    await expect(besluiten.haalDocument(INES, 'IA-1', 'ID-9')).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    await besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 });
    await nietGevonden();
  });

  it('V-I14: zonder de rol, of voordat er iets is aangeboden, bestaat het niet', async () => {
    await voorbereiden.slaOp(IVO, 'IA-1', op());
    await expect(besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 })).rejects.toBeInstanceOf(
      InkomensaanvraagNietGevonden,
    );
    await biedAan(1);
    for (const ander of [IVO, { ...INES, rollen: ['jeugdbesluitvormer'] }]) {
      await expect(besluiten.lijst(ander)).rejects.toBeInstanceOf(GeenInkomensrol);
      await expect(besluiten.inzien(ander, 'IA-1')).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
      await expect(besluiten.stelVast(ander, 'IA-1', { volgnummer: 1, versie: 2 })).rejects.toBeInstanceOf(
        InkomensaanvraagNietGevonden,
      );
      await expect(besluiten.stuurTerug(ander, 'IA-1', { volgnummer: 1, versie: 2 }, 'Reden')).rejects.toBeInstanceOf(
        InkomensaanvraagNietGevonden,
      );
    }
    expect(opslag.besluiten).toEqual([]);
  });
});

describe('V-I28: niet behandelen als gevraagde stukken uitbleven (R-063; B-007 art. 4:5)', () => {
  const KAN = {
    stukken: ['bewijs van inkomen'],
    gevraagdOp: '2027-02-10',
    uiterlijk: '2027-02-20',
    bekendTotEnMet: '2027-03-20',
  };
  const rustOp = { beoordeling: 0, berekening: null, feit: 3 };
  const nietBehandelen = (anders: Partial<OpTeSlaan> = {}) =>
    op({ rustOp, aanbieden: true, ...anders }, { nietBehandelen: true });

  /** Niets beoordeeld of berekend; Ivo vroeg op 10 februari om twee stukken, en alleen het besluit van de Raad kwam. */
  beforeEach(() => {
    opslag.beoordelingen = [];
    opslag.berekeningen = [];
    opslag.feiten['IA-1'] = [...FEITEN_VAN_NORA];
    const verzoek = {
      stukken: ['besluit van de Raad', 'bewijs van inkomen'],
      gevraagdOp: kalenderdatum('2027-02-10'),
      tijdstip: '2027-02-10T10:00:00.000Z',
      uiterlijk: kalenderdatum('2027-02-20'),
    } as const;
    opslag.aanvulverzoeken = [{ aanvraag: 'IA-1', actor: 'u-ivo', verzoek }];
    opslag.audit = [];
  });

  it('de consulent stelt het voor zonder beoordeling, en de besluitvormer stelt het vast', async () => {
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({
      voorstel: { soort: 'geen', reden: 'beoordeling niet klaar' },
      nietBehandelen: false,
      kanNietBehandelen: KAN,
      rustOp,
    });
    const na = await voorbereiden.slaOp(IVO, 'IA-1', nietBehandelen());
    expect(na).toMatchObject({
      stand: 'wacht op vaststellen',
      nietBehandelen: true,
      eerstLatenReageren: false,
      tekst: { kern: { soort: 'niet behandelen', stukken: ['bewijs van inkomen'] }, berekening: [] },
    });
    expect(await besluiten.inzien(INES, 'IA-1')).toMatchObject({ berekening: null, bekendTotEnMet: '2027-03-20' });
    expect(await besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 })).toMatchObject({
      kenmerk: 'B-2027-000001',
    });
    // Er is niets toegekend: geen draagkracht verbruikt en niets om te betalen.
    expect([opslag.draagkracht, opslag.betaalopdrachten]).toEqual([[], []]);
    expect(opslag.besluiten[0]?.besluit.kern).toEqual({ soort: 'niet behandelen', stukken: ['bewijs van inkomen'] });
    expect(JSON.stringify(opslag.audit)).not.toMatch(/bewijs van inkomen|aangetoond/);
  });

  it('de lijst noemt de laatste dag om het bekend te maken, en zet het op die dag tussen de andere besluiten', async () => {
    await voorbereiden.slaOp(IVO, 'IA-1', nietBehandelen());
    expect(await besluiten.lijst(INES)).toMatchObject([
      { id: 'IA-1', beslissing: { einddatum: '2027-04-15' }, bekendTotEnMet: '2027-03-20' },
    ]);
  });

  it('komt het stuk alsnog, dan vervalt de aanbieding', async () => {
    await voorbereiden.slaOp(IVO, 'IA-1', nietBehandelen());
    opslag.ontvangsten.push({
      aanvraag: 'IA-1',
      actor: 'u-ivo',
      soort: 'bewijs van inkomen',
      ontvangenOp: kalenderdatum('2027-02-22'),
      vastgelegdOp: NU,
    });
    await expect(besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 })).rejects.toEqual(
      geweigerd('onderbouwing veranderd'),
    );
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({ veranderd: true, kanNietBehandelen: null });
    await expect(voorbereiden.slaOp(IVO, 'IA-1', nietBehandelen({ gezien: 1 }))).rejects.toEqual(
      new InkomensinvoerGeweigerd('niet behandelen past niet'),
    );
  });

  it('na vier weken kan het niet meer, ook niet als het al was aangeboden', async () => {
    await voorbereiden.slaOp(IVO, 'IA-1', nietBehandelen());
    const later = new Bijstandsbesluiten(
      opslag,
      inhoud,
      () => '2027-03-21T10:00:00.000Z',
      'proefversie',
      () => 'IB-1',
    );
    await expect(later.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 })).rejects.toEqual(
      geweigerd('onderbouwing veranderd'),
    );
    expect(opslag.besluiten).toEqual([]);
  });

  it('zonder die keuze blijft er gewoon geen voorstel', async () => {
    await expect(voorbereiden.slaOp(IVO, 'IA-1', op({ rustOp }))).rejects.toEqual(geweigerd('beoordeling niet klaar'));
  });
});
