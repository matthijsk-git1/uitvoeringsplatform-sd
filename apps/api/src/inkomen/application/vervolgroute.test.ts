import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { centen } from '../domain/centen.js';
import { GEEN_KEUZES } from '../domain/inkomensbesluit.js';
import type { VastgelegdFeit } from '../domain/inkomensfeit.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BijstandBehandelen } from './bijstand-behandelen.js';
import { BijstandBeoordelen, InkomensinvoerGeweigerd, InkomensstandPastNiet } from './bijstand-beoordelen.js';
import { BijstandBerekenen } from './bijstand-berekenen.js';
import { BijstandVervolgen, type NieuwVervolg, VERVOLG_VELDEN } from './bijstand-vervolgen.js';
import { BijstandsbesluitVoorbereiden } from './bijstandsbesluit-voorbereiden.js';
import { Bijstandsbesluiten } from './bijstandsbesluiten.js';
import { bijstandsaanvraag, FEITEN_VAN_NORA, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';

// R-070 De Raad verlaagt de eigen bijdrage na de toekenning (docs/context/inkomen/regels.md; V-I8, V-I18, V-I26). Synthetische ID's.

const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const INES: Inkomensmedewerker = { id: 'u-ines', gemeente: VLIETDORP, rollen: ['inkomensbesluitvormer'] };
const BEOORDELEN = 'bijstand beoordelen';
const RUST_OP = { beoordeling: 1, berekening: 1, feit: 4 };

let nu: string;
let opslag: GeheugenInkomenswerk;
let vervolgen: BijstandVervolgen;
let voorbereiden: BijstandsbesluitVoorbereiden;
const audit = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);
const past = (reden: InkomensstandPastNiet['reden']) => new InkomensstandPastNiet(reden);
const fout = (reden: InkomensinvoerGeweigerd['reden']) => new InkomensinvoerGeweigerd(reden);

const VERLAAGD: NieuwVervolg = {
  soort: 'besluit van de Raad',
  eigenBijdrage: centen(19_600),
  besluit: { datum: kalenderdatum('2027-04-19'), kenmerk: '2 AB 1234', soort: 'gewone toevoeging', verlaging: true },
};
const TERUG: NieuwVervolg = {
  soort: 'teruggave',
  bedrag: centen(22_800),
  betaaldDoor: 'Raad',
  stuk: 'Brief van de Raad van 28 april',
  geldtVanaf: kalenderdatum('2027-05-03'),
};
const INGETROKKEN: NieuwVervolg = {
  soort: 'toevoeging ingetrokken',
  reden: 'eigen bijdrage niet betaald',
  geldtVanaf: kalenderdatum('2027-04-19'),
};
const leg = (nieuw: NieuwVervolg, gezien: number, vervangt: number | null = null) =>
  vervolgen.legVast(IVO, 'IA-1', { nieuw, gezien, vervangt, bekendOp: kalenderdatum(nu.slice(0, 10)) });

/** V-I8: € 424,00 is op 1 maart toegekend en via het portaal bekendgemaakt. Met `kosten` op nee is het een afwijzing. */
async function besloten(kosten: 'ja' | 'nee' = 'ja'): Promise<void> {
  const ja = { antwoord: 'ja', toelichting: '' } as const;
  const beoordeling =
    kosten === 'ja'
      ? { ...LEGE_BEOORDELING, kosten: ja, noodzaak: ja, omstandigheden: ja }
      : { ...LEGE_BEOORDELING, kosten: { antwoord: 'nee', toelichting: 'Geen nota' } as const };
  opslag.beoordelingen = [{ aanvraag: 'IA-1', versie: 1, beoordeling, tijdstip: nu, actor: 'u-ivo' }];
  opslag.feiten['IA-1'] = [
    ...FEITEN_VAN_NORA,
    {
      soort: 'eigen bijdrage',
      bedrag: centen(42_400),
      volgnummer: 4,
      geldtVanaf: kalenderdatum('2027-02-01'),
      bekendOp: kalenderdatum('2027-02-22'),
      vervangt: null,
      herkomst: 'medewerker',
      vastgelegdOp: nu,
    } satisfies VastgelegdFeit,
  ];
  const opgave = { andereKosten: [], eerdereKosten: null, verlaging: null, gezien: 0, bijstand: centen(42_400) };
  if (kosten === 'ja') await new BijstandBerekenen(opslag, () => nu).legVast(IVO, 'IA-1', opgave);
  await voorbereiden.slaOp(IVO, 'IA-1', {
    gezien: 0,
    rustOp: kosten === 'ja' ? RUST_OP : { ...RUST_OP, berekening: null },
    keuzes: { ...GEEN_KEUZES, motivering: 'Synthetisch' },
    aanbieden: true,
  });
  const besluiten = new Bijstandsbesluiten(
    opslag,
    new GeheugenInhoudsopslag(),
    () => nu,
    'proefversie',
    () => randomUUID(),
  );
  await besluiten.stelVast(INES, 'IA-1', 1);
}

beforeEach(async () => {
  nu = '2027-03-01T10:00:00.000Z';
  opslag = new GeheugenInkomenswerk();
  vervolgen = new BijstandVervolgen(opslag, () => nu);
  voorbereiden = new BijstandsbesluitVoorbereiden(opslag, () => nu);
  const aanvraag = bijstandsaanvraag('IA-1', { instemmingPortaalOp: '2027-02-08T09:15:00.000Z' });
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag }];
  opslag.personen = { 'p-nora': { voornamen: 'Nora', achternaam: 'Synthetisch', geboortedatum: '1992-02-09' } };
  opslag.toewijzingen = [
    { aanvraag: 'IA-1', nummer: 1, consulent: 'u-ivo', reden: null, toelichting: null, actor: 'u-iman', tijdstip: nu },
  ];
  opslag.oppakkingen = [{ aanvraag: 'IA-1', nummer: 1 }];
  await besloten();
  nu = '2027-05-10T10:00:00.000Z';
  opslag.audit = [];
});

describe('vastleggen wat er na de toekenning gebeurt (R-070)', () => {
  it('V-I8: het nieuwe besluit van de Raad en de teruggave geven samen een verschil van 228,00', async () => {
    const eerst = await vervolgen.inzien(IVO, 'IA-1');
    expect(Object.keys(eerst).sort()).toEqual([...VERVOLG_VELDEN].sort());
    expect(eerst).toMatchObject({ gezien: 4, vervolg: { verschil: 0 }, feiten: [], taken: [] });

    expect(await leg(VERLAAGD, 4)).toMatchObject({
      gezien: 5,
      vervolg: { verschil: 22_800, hoogstens: 0 },
      feiten: [{ volgnummer: 5, geldtVanaf: '2027-04-19', bekendOp: '2027-05-10', raadsbesluit: VERLAAGD.besluit }],
      taken: [{ soort: 'teruggave nagaan', feit: 5 }],
    });
    expect(await leg(TERUG, 5)).toMatchObject({
      vervolg: { toegekend: 42_400, bijstandNu: 19_600, verschil: 22_800, teruggekregen: 22_800, hoogstens: 22_800 },
      feiten: [{ volgnummer: 5 }, { volgnummer: 6, geldtVanaf: '2027-05-03', betaaldDoor: 'Raad' }],
      taken: [{ soort: 'terugvordering beoordelen', feit: 6 }],
    });
    expect(audit()).toEqual([
      ['u-ivo', 'raadplegen', 'inkomensfeit', 'IA-1', BEOORDELEN],
      ['u-ivo', 'vastleggen', 'inkomensfeit', 'IA-1/5', BEOORDELEN],
      ['u-ivo', 'vastleggen', 'inkomensfeit', 'IA-1/6', BEOORDELEN],
    ]);
    expect(JSON.stringify(opslag.audit)).not.toMatch(/19600|22800|1234|Brief/);
  });

  it('V-I8, punt 4: het eerste besluit, de beoordeling en de berekening blijven precies zoals ze waren', async () => {
    const beoordelen = new BijstandBeoordelen(opslag, () => nu);
    const berekenen = new BijstandBerekenen(opslag, () => nu);
    const alles = async () => [
      await beoordelen.inzien(IVO, 'IA-1'),
      await berekenen.inzien(IVO, 'IA-1'),
      await voorbereiden.inzien(IVO, 'IA-1'),
    ];
    const voor = await alles();
    await leg(VERLAAGD, 4);
    await leg(TERUG, 5);
    expect(await alles()).toEqual(voor);
  });

  it('V-I26: is er niets terugbetaald, dan handelt een mens het af, met wat hij deed', async () => {
    await leg(VERLAAGD, 4);
    await expect(vervolgen.handelAf(IVO, 'IA-1', 5, ' ')).rejects.toEqual(fout('geen toelichting'));
    const na = await vervolgen.handelAf(IVO, 'IA-1', 5, ' Nora betaalde haar advocaat nog niets. ');
    expect(na.taken).toEqual([]);
    expect(na.feiten).toMatchObject([
      { volgnummer: 5, afgehandeld: { toelichting: 'Nora betaalde haar advocaat nog niets.', tijdstip: nu } },
    ]);
    expect(audit().at(-1)).toEqual(['u-ivo', 'afhandelen', 'inkomensafhandeling', 'IA-1/5', BEOORDELEN]);
    expect(JSON.stringify(opslag.audit)).not.toContain('advocaat');
    await expect(vervolgen.handelAf(IVO, 'IA-1', 5, 'Nog een keer')).rejects.toEqual(past('niets af te handelen'));
  });

  it('V-I26, punt 4: een ingetrokken toevoeging is een taak en verder niets', async () => {
    expect(await leg(INGETROKKEN, 4)).toMatchObject({
      vervolg: { verschil: 0, hoogstens: 0 },
      feiten: [{ volgnummer: 5, reden: 'eigen bijdrage niet betaald' }],
      taken: [{ soort: 'toevoeging ingetrokken', feit: 5 }],
    });
  });

  it('is er iets terug te vorderen, dan handelt niemand iets af: dat vraagt eerst een besluit', async () => {
    await leg(VERLAAGD, 4);
    await leg({ ...TERUG, bedrag: centen(10_000) }, 5);
    const na = await leg(INGETROKKEN, 6);
    expect(na.taken).toEqual([
      { soort: 'terugvordering beoordelen', feit: 6 },
      { soort: 'teruggave nagaan', feit: 5 },
      { soort: 'toevoeging ingetrokken', feit: 7 },
    ]);
    for (const feit of [5, 6, 7]) {
      await expect(vervolgen.handelAf(IVO, 'IA-1', feit, 'Gedaan')).rejects.toEqual(past('eerst een besluit'));
    }
    // Blijkt er toch niets terugbetaald, dan kan het wel.
    await leg({ ...TERUG, bedrag: centen(0) }, 7, 6);
    expect((await vervolgen.handelAf(IVO, 'IA-1', 7, 'Uitgezocht')).taken).toEqual([
      { soort: 'teruggave nagaan', feit: 5 },
    ]);
  });

  it('een fout is te corrigeren, maar niet in een feit waar het besluit op rust', async () => {
    await leg(VERLAAGD, 4);
    const beter: NieuwVervolg = { ...VERLAAGD, eigenBijdrage: centen(26_800) };
    await expect(leg(beter, 5, 4)).rejects.toEqual(fout('feit hoort bij het besluit'));
    expect(await leg(beter, 5, 5)).toMatchObject({
      vervolg: { eigenBijdrageNu: 26_800, verschil: 15_600 },
      feiten: [
        { volgnummer: 5, gecorrigeerd: true },
        { volgnummer: 6, vervangt: 5 },
      ],
    });
  });

  it('de aanvraag komt terug bovenaan de werkvoorraad zolang er iets te doen is', async () => {
    const zaken = new BijstandBehandelen(opslag, new GeheugenInhoudsopslag(), () => nu);
    const nodig = async () => (await zaken.werkvoorraad(IVO)).map((r) => r.vervolgNodig);
    expect(await nodig()).toEqual([false]);
    await leg(VERLAAGD, 4);
    expect(await nodig()).toEqual([true]);
    await vervolgen.handelAf(IVO, 'IA-1', 5, 'Niets terugbetaald');
    expect(await nodig()).toEqual([false]);
  });
});

describe('niet vast te leggen', () => {
  it('zonder besluit, of na een afwijzing', async () => {
    opslag.besluiten = [];
    expect(await vervolgen.inzien(IVO, 'IA-1')).toMatchObject({ vervolg: null, feiten: [], taken: [] });
    await expect(leg(VERLAAGD, 4)).rejects.toEqual(past('geen toekenning'));
    Object.assign(opslag, { concepten: [], aanbiedingen: [], bekendmakingen: [], berekeningen: [], draagkracht: [] });
    await besloten('nee');
    await expect(leg(VERLAAGD, 4)).rejects.toEqual(past('geen toekenning'));
    expect(audit().at(-1)).toEqual(['u-ivo', 'vastleggen geweigerd', 'inkomensfeit', 'IA-1', BEOORDELEN]);
  });

  it('met een oud scherm, een dag in de toekomst of een teruggave zonder stuk', async () => {
    await expect(leg(VERLAAGD, 3)).rejects.toEqual(past('feiten veranderd'));
    const besluit = { ...VERLAAGD.besluit, datum: kalenderdatum('2027-05-11') };
    await expect(leg({ ...VERLAAGD, besluit }, 4)).rejects.toEqual(fout('datum in de toekomst'));
    await expect(leg({ ...TERUG, stuk: '' }, 4)).rejects.toEqual(fout('geen stuk'));
    expect(opslag.feiten['IA-1']).toHaveLength(4);
  });

  it('door een ander, of voordat de nieuwe consulent de aanvraag oppakte', async () => {
    const ina: Inkomensmedewerker = { ...IVO, id: 'u-ina' };
    const verzoek = { nieuw: VERLAAGD, gezien: 4, vervangt: null, bekendOp: kalenderdatum('2027-05-10') };
    await expect(vervolgen.inzien(ina, 'IA-1')).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    await expect(vervolgen.legVast(ina, 'IA-1', verzoek)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    await expect(vervolgen.legVast(INES, 'IA-1', verzoek)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    opslag.oppakkingen = [];
    await expect(leg(VERLAAGD, 4)).rejects.toEqual(past('nog niet opgepakt'));
  });
});
