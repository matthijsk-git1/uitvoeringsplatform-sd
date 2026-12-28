import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { InkomensdossierSluiten } from './dossier-sluiten.js';
import type { GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { GeenInkomensrol, type Inkomensmedewerker } from './inkomensmedewerker.js';
import {
  DOSSIER_OP_DE_LIJST_VELDEN,
  InkomensVernietigingslijst,
  UITGEZONDERD_DOSSIER_VELDEN,
} from './vernietigingslijst.js';
import { IVO, VERLAAGD, VLIETDORP, Vervolgopstelling } from './vervolgopstelling.testhulp.js';

// R-073 De vernietigingslijst van Inkomen (docs/context/inkomen/regels.md; ADR-0041, aanvulling 2026-12-27; V-I31). Synthetische ID's.

const DOEL = 'bewaartermijn inkomen bewaken';
const TESSA: Inkomensmedewerker = { id: 'u-tessa', gemeente: VLIETDORP, rollen: ['inkomensteamleider'] };
const GESLOTEN = '2027-03-22T10:00:00.000Z';
const AAN_DE_BEURT = '2037-03-23T10:00:00.000Z';

let proef: Vervolgopstelling;
let opslag: GeheugenInkomenswerk;
let lijst: InkomensVernietigingslijst;

const sluit = () => new InkomensdossierSluiten(opslag, () => proef.nu).sluit(IVO, 'IA-1');
const akkoord = (wie = TESSA) => lijst.geefAkkoord(wie, 'IA-1', true);
const zonderUit = (reden?: string, einddatum?: string) =>
  lijst.zonderUit(TESSA, 'IA-1', { reden, einddatum: einddatum === undefined ? undefined : kalenderdatum(einddatum) });
const standen = async () => (await lijst.bekijk(TESSA)).map((d) => d.stand);

beforeEach(async () => {
  proef = new Vervolgopstelling();
  ({ opslag } = proef);
  opslag.teams = [
    { gemeente: 'vlietdorp', id: 'inkomen', naam: 'Team Inkomen', leiders: ['u-tessa'], consulenten: ['u-ivo'] },
    { gemeente: 'vlietdorp', id: 'ander', naam: 'Ander team', leiders: ['u-tom'], consulenten: [] },
  ];
  const categorie = { omschrijving: 'Synthetisch', grondslag: 'Synthetisch' };
  opslag.bewaarcategorieen = [
    { ...categorie, nummer: '8.1', resultaat: 'verstrekt', termijn: { jaren: 10 } },
    { ...categorie, nummer: '8.2', resultaat: 'afgewezen', termijn: { jaren: 5 } },
  ];
  await proef.besluit();
  const kenmerk = opslag.betaalopdrachten.at(-1)?.kenmerk ?? '';
  opslag.betaalverloop[kenmerk] = { pogingen: [], systeemstand: 'uitgevoerd', weigerreden: null };
  proef.nu = GESLOTEN;
  await sluit();
  proef.nu = AAN_DE_BEURT;
  opslag.audit = [];
  lijst = new InkomensVernietigingslijst(opslag, () => proef.nu);
});

describe('de lijst (R-073)', () => {
  it('V-I31, punt 1: de dag na de vroegste dag, met vaste velden en een auditregel', async () => {
    proef.nu = '2037-03-22T10:00:00.000Z';
    expect(await lijst.bekijk(TESSA)).toEqual([]);
    expect(proef.audit()).toEqual([]);
    proef.nu = AAN_DE_BEURT;
    const [dossier, ...rest] = await lijst.bekijk(TESSA);
    expect(rest).toEqual([]);
    expect(Object.keys(dossier ?? {}).sort()).toEqual([...DOSSIER_OP_DE_LIJST_VELDEN].sort());
    expect(dossier).toEqual({
      id: 'IA-1',
      zaaknummer: opslag.aanvragen[0]?.aanvraag.zaaknummer,
      categorie: { nummer: '8.1', omschrijving: 'Synthetisch' },
      grondslag: 'Synthetisch',
      geslotenOp: '2027-03-22',
      vroegsteDagVanVernietigen: '2037-03-22',
      stand: 'wacht op controle',
    });
    expect(proef.audit()).toEqual([['u-tessa', 'raadplegen', 'inkomensaanvraag', 'IA-1', DOEL]]);
  });

  it('een dossier van een ander team staat er niet op; zonder de rol is er geen lijst', async () => {
    expect(await lijst.bekijk({ ...TESSA, id: 'u-tom' })).toEqual([]);
    for (const rollen of [['teamleider'], ['inkomensconsulent'], ['inkomensbesluitvormer'], ['beheerder']]) {
      await expect(lijst.bekijk({ ...TESSA, rollen })).rejects.toBeInstanceOf(GeenInkomensrol);
    }
    expect(proef.audit()).toEqual([]);
  });

  it('een dossier zonder ingerichte termijn staat er nooit op', async () => {
    opslag.bewaarcategorieen = [];
    expect(await standen()).toEqual([]);
  });
});

describe('akkoord geven', () => {
  it('V-I31, punt 2: alleen als de teamleider naging dat er geen bezwaar of beroep loopt', async () => {
    await expect(lijst.geefAkkoord(TESSA, 'IA-1', false)).rejects.toEqual(
      new InkomensinvoerGeweigerd('bezwaar niet nagegaan'),
    );
    expect(opslag.vernietigingsoordelen).toEqual([]);
    expect(await akkoord()).toMatchObject({ id: 'IA-1', stand: 'akkoord' });
    expect(opslag.vernietigingsoordelen).toEqual([
      {
        aanvraag: 'IA-1',
        oordeel: 'akkoord',
        geslotenOp: GESLOTEN,
        geenBezwaar: true,
        reden: null,
        einddatum: null,
        actor: 'u-tessa',
        tijdstip: AAN_DE_BEURT,
      },
    ]);
    expect(await standen()).toEqual(['akkoord']);
    expect(proef.audit()).toEqual([
      ['u-tessa', 'akkoord op vernietigen geweigerd', 'inkomensaanvraag', 'IA-1', DOEL],
      ['u-tessa', 'akkoord op vernietigen', 'inkomensaanvraag', 'IA-1', DOEL],
      ['u-tessa', 'raadplegen', 'inkomensaanvraag', 'IA-1', DOEL],
    ]);
  });

  it('een tweede akkoord, en een akkoord vóór het dossier aan de beurt is, gaan niet door', async () => {
    await akkoord();
    await expect(akkoord()).rejects.toEqual(new InkomensstandPastNiet('al akkoord'));
    proef.nu = '2037-03-22T10:00:00.000Z';
    await expect(akkoord()).rejects.toEqual(new InkomensstandPastNiet('niet op de lijst'));
    expect(opslag.vernietigingsoordelen).toHaveLength(1);
  });

  it('V-I31, punt 3: gaat het dossier open en later weer dicht, dan is het akkoord vervallen', async () => {
    await akkoord();
    await proef.leg(VERLAAGD, 4);
    expect(await standen()).toEqual([]);
    await expect(akkoord()).rejects.toEqual(new InkomensstandPastNiet('niet op de lijst'));
    await proef.vervolgen.handelAf(IVO, 'IA-1', 5, 'Synthetisch');
    await sluit();
    expect(await standen()).toEqual([]);
    proef.nu = '2047-03-24T10:00:00.000Z';
    expect(await standen()).toEqual(['wacht op controle']);
  });
});

describe('uitzonderen', () => {
  it('V-I31, punt 4: met een reden, tot en met de einddatum; daarna wacht het weer op controle', async () => {
    await akkoord();
    expect(await zonderUit('  Er loopt een klacht  ', '2037-06-30')).toEqual({
      id: 'IA-1',
      uitgezonderdTotEnMet: '2037-06-30',
    });
    expect(opslag.vernietigingsoordelen.at(-1)).toMatchObject({
      oordeel: 'uitzondering',
      reden: 'Er loopt een klacht',
      geenBezwaar: false,
    });
    proef.nu = '2037-06-30T10:00:00.000Z';
    expect(await standen()).toEqual([]);
    proef.nu = '2037-07-01T10:00:00.000Z';
    expect(await standen()).toEqual(['wacht op controle']);
  });

  it.each([
    [undefined, '2037-06-30', 'reden ontbreekt'],
    ['  ', '2037-06-30', 'reden ontbreekt'],
    ['x'.repeat(501), '2037-06-30', 'reden te lang'],
    ['Synthetisch', undefined, 'einddatum ontbreekt'],
    ['Synthetisch', '2037-03-23', 'einddatum niet in de toekomst'],
  ] as const)('zonder geldige reden en einddatum niet (%#)', async (reden, einddatum, fout) => {
    await expect(zonderUit(reden, einddatum)).rejects.toEqual(new InkomensinvoerGeweigerd(fout));
    expect(opslag.vernietigingsoordelen).toEqual([]);
    expect(proef.audit()).toEqual([
      ['u-tessa', 'uitzonderen van vernietigen geweigerd', 'inkomensaanvraag', 'IA-1', DOEL],
    ]);
  });
});

describe('het overzicht van uitgezonderde dossiers (V-I35)', () => {
  const overzicht = () => lijst.bekijkUitgezonderd(TESSA);
  const wijzig = (vervangt: number, reden: string | undefined, einddatum: string) =>
    lijst.zonderUit(TESSA, 'IA-1', { reden, einddatum: kalenderdatum(einddatum), vervangt });
  const GELDT_NIET = new InkomensstandPastNiet('uitzondering geldt niet meer');

  beforeEach(async () => {
    opslag.namen = { 'u-tessa': 'Tessa Synthetisch' };
    await zonderUit('Er loopt een klacht', '2037-06-30');
    opslag.audit = [];
    proef.nu = '2037-04-01T10:00:00.000Z';
  });

  it('punt 1: tot wanneer, waarom en wie, met vaste velden en een auditregel', async () => {
    expect(await standen()).toEqual([]);
    const [dossier, ...rest] = await overzicht();
    expect(rest).toEqual([]);
    expect(Object.keys(dossier ?? {}).sort()).toEqual([...UITGEZONDERD_DOSSIER_VELDEN].sort());
    expect(dossier).toEqual({
      id: 'IA-1',
      zaaknummer: opslag.aanvragen[0]?.aanvraag.zaaknummer,
      geslotenOp: '2027-03-22',
      uitgezonderdTotEnMet: '2037-06-30',
      reden: 'Er loopt een klacht',
      door: 'Tessa Synthetisch',
      vastgelegdOp: '2037-03-23',
      uitzondering: 1,
    });
    expect(proef.audit()).toEqual([['u-tessa', 'raadplegen', 'inkomensaanvraag', 'IA-1', DOEL]]);
    opslag.namen = {};
    expect((await overzicht())[0]?.door).toBeNull();
  });

  it('punt 2 en 5: een andere laatste dag is een nieuw oordeel; alleen het laatste telt', async () => {
    expect(await wijzig(1, ' Klacht is klaar ', '2037-04-30')).toEqual({
      id: 'IA-1',
      uitgezonderdTotEnMet: '2037-04-30',
    });
    expect(opslag.vernietigingsoordelen.map((o) => [o.oordeel, o.reden, o.einddatum])).toEqual([
      ['uitzondering', 'Er loopt een klacht', '2037-06-30'],
      ['uitzondering', 'Klacht is klaar', '2037-04-30'],
    ]);
    expect(proef.audit()).toEqual([['u-tessa', 'uitzonderen van vernietigen', 'inkomensaanvraag', 'IA-1', DOEL]]);
    expect(await overzicht()).toMatchObject([
      { uitgezonderdTotEnMet: '2037-04-30', reden: 'Klacht is klaar', vastgelegdOp: '2037-04-01', uitzondering: 2 },
    ]);
    proef.nu = '2037-05-01T10:00:00.000Z';
    expect(await overzicht()).toEqual([]);
    expect(await standen()).toEqual(['wacht op controle']);
  });

  it('punt 3: altijd een reden, en een dag na vandaag', async () => {
    await expect(wijzig(1, undefined, '2037-04-30')).rejects.toEqual(new InkomensinvoerGeweigerd('reden ontbreekt'));
    await expect(wijzig(1, 'Synthetisch', '2037-04-01')).rejects.toEqual(
      new InkomensinvoerGeweigerd('einddatum niet in de toekomst'),
    );
    expect(opslag.vernietigingsoordelen).toHaveLength(1);
  });

  it('punt 4: een uitzondering die intussen is gewijzigd of voorbij is, gaat niet door', async () => {
    await wijzig(1, 'Synthetisch', '2037-04-30');
    await expect(wijzig(1, 'Synthetisch', '2037-12-31')).rejects.toEqual(GELDT_NIET);
    proef.nu = '2037-05-01T10:00:00.000Z';
    await expect(wijzig(2, 'Synthetisch', '2037-12-31')).rejects.toEqual(GELDT_NIET);
    expect(opslag.vernietigingsoordelen).toHaveLength(2);
    expect(proef.audit().map(([, handeling]) => handeling)).toEqual([
      'uitzonderen van vernietigen',
      'uitzonderen van vernietigen geweigerd',
      'uitzonderen van vernietigen geweigerd',
    ]);
  });

  it('een uitgezonderd dossier krijgt geen akkoord, en geen tweede uitzondering vanaf de lijst', async () => {
    await expect(akkoord()).rejects.toEqual(new InkomensstandPastNiet('niet op de lijst'));
    await expect(zonderUit('Synthetisch', '2037-12-31')).rejects.toEqual(new InkomensstandPastNiet('niet op de lijst'));
    expect(opslag.vernietigingsoordelen).toHaveLength(1);
  });

  it('punt 6: gaat het dossier open, dan staat het er niet meer', async () => {
    await proef.leg(VERLAAGD, 4);
    expect(await overzicht()).toEqual([]);
    await expect(wijzig(1, 'Synthetisch', '2037-12-31')).rejects.toEqual(GELDT_NIET);
  });

  it('punt 7: alleen voor de teamleider van het team', async () => {
    expect(await lijst.bekijkUitgezonderd({ ...TESSA, id: 'u-tom' })).toEqual([]);
    for (const rollen of [['teamleider'], ['inkomensconsulent'], ['inkomensbesluitvormer'], ['beheerder']]) {
      await expect(lijst.bekijkUitgezonderd({ ...TESSA, rollen })).rejects.toBeInstanceOf(GeenInkomensrol);
    }
    expect(proef.audit()).toEqual([]);
  });
});

describe('wie het mag', () => {
  it.each([
    ['een teamleider van een ander team', { ...TESSA, id: 'u-tom' }],
    ['een teamleider van de Wmo', { ...TESSA, rollen: ['teamleider'] }],
    ['de consulent van het dossier', IVO],
    ['iemand van een andere gemeente', { ...TESSA, gemeente: 'heuvelstad' as typeof VLIETDORP }],
  ])('%s krijgt "bestaat niet", met een auditregel', async (_, wie) => {
    await expect(akkoord(wie)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    await expect(lijst.zonderUit(wie, 'IA-1', {})).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    expect(proef.audit().map(([, handeling]) => handeling)).toEqual([
      'akkoord op vernietigen geweigerd',
      'uitzonderen van vernietigen geweigerd',
    ]);
    expect(opslag.vernietigingsoordelen).toEqual([]);
  });

  it('een dossier dat iemand anders vasthoudt, geeft een auditregel en geen oordeel', async () => {
    opslag.bezet = true;
    await expect(akkoord()).rejects.toBeInstanceOf(MeldingBezet);
    expect(proef.audit().map(([, handeling]) => handeling)).toEqual(['akkoord op vernietigen bezet']);
  });
});
