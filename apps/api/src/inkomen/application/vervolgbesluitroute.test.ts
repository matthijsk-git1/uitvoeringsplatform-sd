import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Systeemstand } from '../domain/betaling.js';
import { centen } from '../domain/centen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BijstandBehandelen } from './bijstand-behandelen.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './bijstand-beoordelen.js';
import { InkomensbesluitOnvolledig } from './bijstandsbesluit-voorbereiden.js';
import { BijstandsbesluitVersturen } from './bijstandsbesluit-versturen.js';
import type { GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';
import {
  VERVOLGBESLUIT_VELDEN,
  type VervolgbesluitOpTeSlaan,
  VervolgbesluitVoorbereiden,
} from './vervolgbesluit-voorbereiden.js';
import { INES, IVO, TERUG, VERLAAGD, Vervolgopstelling } from './vervolgopstelling.testhulp.js';

// R-068 en R-070 Terugvorderen, of ervan afzien, met een tweede besluit naast het eerste (docs/context/inkomen/regels.md; ADR-0047; V-I8, V-I18, V-I23).
// Synthetische ID's.

const BEOORDELEN = 'bijstand beoordelen';
const NEMEN = 'inkomensbesluit nemen';
const MOTIVERING = 'Nora kreeg het geld in april terug en heeft geen schulden.';

let proef: Vervolgopstelling;
let opslag: GeheugenInkomenswerk;
let voorbereiden: VervolgbesluitVoorbereiden;
let versturen: BijstandsbesluitVersturen;
const past = (reden: InkomensstandPastNiet['reden']) => new InkomensstandPastNiet(reden);
const fout = (reden: InkomensinvoerGeweigerd['reden']) => new InkomensinvoerGeweigerd(reden);
const slaOp = (anders: Partial<VervolgbesluitOpTeSlaan> = {}, wie: Inkomensmedewerker = IVO) =>
  voorbereiden.slaOp(wie, 'IA-1', {
    volgnummer: 2,
    gezien: 0,
    feit: 6,
    bedrag: centen(22_800),
    motivering: MOTIVERING,
    aanbieden: true,
    ...anders,
  });
const stelVast = (volgnummer = 2, versie = 1) => proef.besluiten.stelVast(INES, 'IA-1', { volgnummer, versie });
const betaald = (systeemstand: Systeemstand = 'uitgevoerd') => {
  const [opdracht] = opslag.betaalopdrachten;
  const poging = { nummer: 1, tijdstip: '2027-03-02T10:00:00.000Z', nietBekend: false };
  opslag.betaalverloop = { [opdracht?.kenmerk ?? '']: { pogingen: [poging], systeemstand, weigerreden: null } };
};

/** V-I8: na de toekenning verlaagde de Raad de eigen bijdrage naar 196,00 en betaalde hij 228,00 terug. */
async function zetKlaar(instemming?: null): Promise<void> {
  proef = new Vervolgopstelling(instemming);
  ({ opslag } = proef);
  voorbereiden = new VervolgbesluitVoorbereiden(opslag, () => proef.nu);
  versturen = new BijstandsbesluitVersturen(
    opslag,
    () => proef.nu,
    () => randomUUID(),
  );
  await proef.besluit();
  if (instemming === null) await versturen.legVerzendingVast(IVO, 'IA-1', '2027-03-01');
  betaald();
  proef.nu = '2027-05-10T10:00:00.000Z';
  await proef.leg(VERLAAGD, 4);
  await proef.leg(TERUG, 5);
  opslag.audit = [];
}

beforeEach(() => zetKlaar());

describe('een besluit na de toekenning voorbereiden', () => {
  it('V-I8: het voorstel begint leeg, met hoeveel er hoogstens terug kan', async () => {
    const leeg = await voorbereiden.inzien(IVO, 'IA-1');
    expect(Object.keys(leeg).sort()).toEqual([...VERVOLGBESLUIT_VELDEN].sort());
    expect(leeg).toMatchObject({
      aan: 'Nora Synthetisch',
      volgnummer: 2,
      stand: 'geen concept',
      versie: 0,
      belet: null,
      vervolg: { verschil: 22_800, hoogstens: 22_800 },
      kern: null,
      feit: 6,
      tekst: null,
      eerder: [],
    });
  });

  it('bedrag en motivering moeten kloppen, en aanbieden vraagt altijd een motivering', async () => {
    for (const bedrag of [0, 22_801]) {
      await expect(slaOp({ bedrag: centen(bedrag) })).rejects.toEqual(fout('bedrag past niet'));
    }
    await expect(slaOp({ motivering: ' ' })).rejects.toEqual(new InkomensbesluitOnvolledig(['motivering']));
    expect(opslag.concepten).toHaveLength(1);
    expect(await slaOp({ motivering: '', aanbieden: false })).toMatchObject({ stand: 'concept', versie: 1 });
  });

  it('een oud scherm slaat niets op', async () => {
    await expect(slaOp({ volgnummer: 1 })).rejects.toEqual(past('besluit veranderd'));
    await expect(slaOp({ gezien: 1 })).rejects.toEqual(past('besluit veranderd'));
    await expect(slaOp({ feit: 5 })).rejects.toEqual(past('onderbouwing veranderd'));
    expect(proef.audit().map(([, handeling]) => handeling)).toEqual(Array(3).fill('aanbieden geweigerd'));
  });

  it('alleen de consulent van de aanvraag', async () => {
    for (const wie of [INES, { ...IVO, id: 'u-ina' }]) {
      await expect(voorbereiden.inzien(wie, 'IA-1')).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
      await expect(slaOp({}, wie)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    }
  });
});

describe('waarom er nu geen besluit kan komen', () => {
  it('V-I26: zolang er niets aantoonbaar terug is', async () => {
    await proef.leg({ ...TERUG, bedrag: centen(0) }, 6, 6);
    expect((await voorbereiden.inzien(IVO, 'IA-1')).belet).toBe('niets terug te vorderen');
    await expect(slaOp({ feit: 7 })).rejects.toEqual(past('niets terug te vorderen'));
  });

  it('V-I23, punt 6: als de betaling niet is uitgevoerd of terugkwam', async () => {
    betaald('teruggeboekt');
    expect((await voorbereiden.inzien(IVO, 'IA-1')).belet).toBe('betaling niet uitgevoerd');
    await expect(slaOp()).rejects.toEqual(past('betaling niet uitgevoerd'));
    opslag.betaalverloop = {};
    await expect(slaOp()).rejects.toEqual(past('betaling niet uitgevoerd'));
  });

  it('V-I29: een geweigerde betaling die buiten het systeem is gedaan, telt als betaald', async () => {
    betaald('geweigerd');
    expect((await voorbereiden.inzien(IVO, 'IA-1')).belet).toBe('betaling niet uitgevoerd');
    const kenmerk = opslag.betaalopdrachten.at(-1)?.kenmerk ?? '';
    const betaaldOp = kalenderdatum('2027-03-20');
    opslag.betaalafhandelingen = [
      { kenmerk, betaaldOp, toelichting: 'Synthetisch', actor: 'u-udo', tijdstip: '2027-03-22T10:00:00.000Z' },
    ];
    expect((await voorbereiden.inzien(IVO, 'IA-1')).belet).toBeNull();
  });

  it('komt de betaling terug nadat het is aangeboden, dan wordt het niet vastgesteld', async () => {
    await slaOp();
    betaald('teruggeboekt');
    await expect(stelVast()).rejects.toEqual(past('onderbouwing veranderd'));
    expect(opslag.besluiten).toHaveLength(1);
  });

  it('na een afwijzing is er niets terug te vorderen', async () => {
    proef = new Vervolgopstelling();
    await proef.besluit('nee');
    voorbereiden = new VervolgbesluitVoorbereiden(proef.opslag, () => proef.nu);
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({ belet: 'geen toekenning', vervolg: null });
    await expect(slaOp({ feit: 4 })).rejects.toEqual(past('geen toekenning'));
  });
});

describe('vaststellen en bekendmaken', () => {
  it('V-I18: het tweede besluit komt naast het eerste, met een eigen bericht en een eigen termijn', async () => {
    const [eerste] = structuredClone(opslag.besluiten);
    const verbruik = structuredClone(opslag.draagkracht);
    expect(await slaOp()).toMatchObject({ stand: 'wacht op vaststellen', kern: { bedrag: 22_800 } });
    expect(await proef.besluiten.lijst(INES)).toMatchObject([{ id: 'IA-1', volgnummer: 2, beslissing: null }]);
    const gezien = await proef.besluiten.inzien(INES, 'IA-1');
    expect(gezien).toMatchObject({
      volgnummer: 2,
      versie: 1,
      beoordeling: null,
      berekening: null,
      vervolg: { hoogstens: 22_800, feiten: [{ volgnummer: 5 }, { volgnummer: 6 }] },
      tekst: { kern: { soort: 'terugvordering', bedrag: 22_800 }, motivering: MOTIVERING },
      kanaal: 'portaal',
      houdtTegen: null,
    });
    expect(await stelVast()).toMatchObject({ dagtekening: '2027-05-10', bezwaarTot: '2027-06-21' });

    expect(opslag.besluiten).toHaveLength(2);
    expect(opslag.besluiten[0]).toEqual(eerste);
    expect(opslag.besluiten[1]?.besluit.kenmerk).not.toBe(eerste?.besluit.kenmerk);
    expect(opslag.berichten.map((b) => b.inhoud)).toMatchObject([
      { volgnummer: 1, kern: { soort: 'toekenning' } },
      { volgnummer: 2, kern: { soort: 'terugvordering', bedrag: 22_800 }, bezwaarTot: '2027-06-21' },
    ]);
    // Terugvorderen betaalt niets uit en verandert het verbruik van de draagkracht niet (J15).
    expect(opslag.betaalopdrachten).toHaveLength(1);
    expect(opslag.draagkracht).toEqual(verbruik);
  });

  it('elke stap staat in de audit, zonder bedrag en zonder motivering', async () => {
    await slaOp();
    await stelVast();
    expect(proef.audit()).toEqual([
      ['u-ivo', 'aanbieden', 'inkomensbesluit', 'IA-1/2', BEOORDELEN],
      ['u-ines', 'bekendmaken', 'inkomensbesluit', 'IA-1/2', NEMEN],
      ['u-ines', 'vaststellen', 'inkomensbesluit', 'IA-1/2', NEMEN],
    ]);
    expect(JSON.stringify(opslag.audit)).not.toMatch(/22800|228,00|schulden/);
  });

  it('na het besluit is er niets meer te doen, en kan er niets dubbel terug', async () => {
    const zaken = new BijstandBehandelen(opslag, new GeheugenInhoudsopslag(), () => proef.nu);
    const nodig = async () => (await zaken.werkvoorraad(IVO)).map((r) => r.vervolgNodig);
    expect(await nodig()).toEqual([true]);
    await slaOp({ bedrag: centen(10_000) });
    await stelVast();
    expect(await nodig()).toEqual([false]);
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({
      volgnummer: 3,
      belet: 'niets terug te vorderen',
      vervolg: { eerderBesloten: 22_800, hoogstens: 0 },
      eerder: [{ volgnummer: 2, tekst: { kern: { bedrag: 10_000 } }, bekendmaking: { kanaal: 'portaal' } }],
    });
  });

  it('V-I18: krijgt Nora later nog iets terug, dan kan er een derde besluit komen over alleen dat deel', async () => {
    await proef.leg({ ...TERUG, bedrag: centen(10_000) }, 6, 6);
    await slaOp({ feit: 7, bedrag: centen(10_000) });
    await stelVast();
    await proef.leg({ ...TERUG, bedrag: centen(5_000), stuk: 'Tweede brief' }, 7);
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({
      volgnummer: 3,
      belet: null,
      vervolg: { teruggekregen: 15_000, eerderBesloten: 10_000, hoogstens: 5_000 },
    });
    await expect(slaOp({ volgnummer: 3, feit: 8, bedrag: centen(5_001) })).rejects.toEqual(fout('bedrag past niet'));
  });

  it('afzien is ook een besluit, met een brief en bezwaar', async () => {
    await slaOp({ bedrag: null, motivering: 'Nora betaalde er haar huurachterstand mee.' });
    await stelVast();
    expect(opslag.besluiten[1]?.besluit).toMatchObject({
      kern: { soort: 'afzien van terugvordering', hoogstens: 22_800 },
      besluit: expect.stringContaining('Wij vorderen niets terug') as string,
    });
    expect((await proef.vervolgen.inzien(IVO, 'IA-1')).taken).toEqual([]);
  });

  it('verandert er iets na het aanbieden, dan is er geen besluit', async () => {
    await slaOp();
    await proef.leg({ ...TERUG, bedrag: centen(20_000) }, 6, 6);
    expect(await proef.besluiten.lijst(INES)).toEqual([]);
    await expect(stelVast()).rejects.toEqual(past('onderbouwing veranderd'));
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({ veranderd: true, tekst: null });
    await slaOp({ gezien: 1, feit: 7, bedrag: centen(20_000) });
    expect(await stelVast(2, 2)).toMatchObject({ id: 'IA-1' });
  });

  it('wie nog naar het eerste besluit kijkt, beslist niet over het tweede', async () => {
    await slaOp();
    await expect(stelVast(1)).rejects.toEqual(past('besluit vastgesteld'));
    await expect(stelVast(3)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    await expect(proef.besluiten.stuurTerug(INES, 'IA-1', { volgnummer: 1, versie: 1 }, 'Synthetisch')).rejects.toEqual(
      past('besluit vastgesteld'),
    );
    expect(opslag.besluiten).toHaveLength(1);
  });

  it('teruggestuurd met een reden, en daarna opnieuw aangeboden', async () => {
    await slaOp();
    await proef.besluiten.stuurTerug(INES, 'IA-1', { volgnummer: 2, versie: 1 }, 'Weeg ook de schulden');
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({
      stand: 'teruggestuurd',
      teruggestuurd: { reden: 'Weeg ook de schulden' },
    });
    await slaOp({ gezien: 1 });
    await expect(stelVast()).rejects.toEqual(past('besluit veranderd'));
    expect(await stelVast(2, 2)).toMatchObject({ id: 'IA-1' });
  });

  it('wie het voorbereidde, stelt het nooit vast', async () => {
    await slaOp();
    const ivoAlsBesluitvormer: Inkomensmedewerker = { ...IVO, rollen: ['inkomensbesluitvormer'] };
    expect(await proef.besluiten.inzien(ivoAlsBesluitvormer, 'IA-1')).toMatchObject({ houdtTegen: 'eigen zaak' });
    await expect(proef.besluiten.stelVast(ivoAlsBesluitvormer, 'IA-1', { volgnummer: 2, versie: 1 })).rejects.toEqual(
      fout('eigen zaak'),
    );
  });
});

describe('zonder instemming met het portaal gaat ook het tweede besluit per post', () => {
  beforeEach(() => zetKlaar(null));

  it('pas de verzending maakt het bekend, en tot dan komt er geen volgend besluit', async () => {
    await slaOp();
    expect(await stelVast()).toMatchObject({ bezwaarTot: null });
    expect(opslag.berichten).toEqual([]);
    const zaken = new BijstandBehandelen(opslag, new GeheugenInhoudsopslag(), () => proef.nu);
    expect(await zaken.werkvoorraad(IVO)).toMatchObject([{ vervolgNodig: true }]);
    expect(await voorbereiden.inzien(IVO, 'IA-1')).toMatchObject({
      volgnummer: 2,
      stand: 'vastgesteld, nog te versturen',
    });
    await expect(slaOp({ gezien: 1 })).rejects.toEqual(past('besluit vastgesteld'));

    await expect(versturen.legVervolgverzendingVast(IVO, 'IA-1', 1, '2027-05-10')).rejects.toEqual(
      past('al bekendgemaakt'),
    );
    proef.nu = '2027-05-11T10:00:00.000Z';
    expect(await versturen.legVervolgverzendingVast(IVO, 'IA-1', 2, '2027-05-11')).toMatchObject({
      volgnummer: 3,
      eerder: [{ volgnummer: 2, bekendmaking: { kanaal: 'post', bezwaarTot: '2027-06-22' } }],
    });
    expect(opslag.betaalopdrachten).toHaveLength(1);
    expect(await zaken.werkvoorraad(IVO)).toMatchObject([{ vervolgNodig: false }]);
  });
});
