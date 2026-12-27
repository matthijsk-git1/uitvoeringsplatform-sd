import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Betaalopdracht } from '../domain/betaling.js';
import { centen } from '../domain/centen.js';
import type { Besluitkern } from '../domain/inkomensbesluit.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BijstandBehandelen } from './bijstand-behandelen.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { BijstandBetalen, zetBetalingKlaar } from './bijstand-betalen.js';
import { bijstandsaanvraag, GeheugenInkomenswerk, REKENING_VAN_NORA } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';
import { CONSULENTBETALING_VELDEN, RekeningnummerWijzigen } from './rekeningnummer-wijzigen.js';

// R-069 Een ander rekeningnummer en een vervangende betaalopdracht (docs/context/inkomen/regels.md; ADR-0049, aanvulling 2026-12-26; V-I23, V-I27).
// Synthetische ID's, en rekeningnummers uit de documentatie van IBAN.

const GEMEENTEN = ['vlietdorp', 'heuvelstad'];
const VLIETDORP = parseGemeente('vlietdorp', GEMEENTEN);
const wie = (id: string, ...rollen: string[]): Inkomensmedewerker => ({ id, gemeente: VLIETDORP, rollen });
const IVO = wie('u-ivo', 'inkomensconsulent');
const UDO = wie('u-udo', 'uitkeringsadministrateur');
const EERSTE = 'a'.repeat(32);
const TWEEDE = '0a1b2c3d00004000800000000000000f';
const ANDER_NUMMER = 'NL20INGB0001234567';

let nu: string;
let opslag: GeheugenInkomenswerk;
let rekening: RekeningnummerWijzigen;
let betalen: BijstandBetalen;
const audit = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);

/** Hoe het met de eerste opdracht staat na haar enige poging. */
const verloopt = (anders: Partial<Pick<Betaalopdracht, 'systeemstand' | 'weigerreden'>>) => {
  const poging = { nummer: 1, tijdstip: '2027-03-02T10:00:00.000Z', nietBekend: false };
  opslag.betaalverloop = { [EERSTE]: { pogingen: [poging], systeemstand: null, weigerreden: null, ...anders } };
};
const TERUG = { systeemstand: 'teruggeboekt' } as const;
const GEWEIGERD = { systeemstand: 'geweigerd', weigerreden: 'rekeningnummer' } as const;

beforeEach(async () => {
  nu = '2027-03-01T10:00:00.000Z';
  opslag = new GeheugenInkomenswerk();
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1') }];
  opslag.personen['p-nora'] = { voornamen: 'Nora', achternaam: 'Synthetisch', geboortedatum: '1992-06-15' };
  opslag.toewijzingen = [{ aanvraag: 'IA-1', nummer: 1, consulent: 'u-ivo' } as never];
  opslag.oppakkingen = [{ aanvraag: 'IA-1', nummer: 1 }];
  const bij = { aanvraag: 'IA-1', volgnummer: 1, tijdstip: nu, actor: 'u-ines' };
  opslag.besluiten = [
    {
      ...bij,
      versie: 1,
      programmaversie: 'proef',
      rol: 'inkomensbesluitvormer',
      besluit: { kern: { soort: 'toekenning' } },
    } as never,
  ];
  const [bekendgemaaktOp, bezwaarTot] = [kalenderdatum('2027-03-01'), kalenderdatum('2027-04-12')];
  opslag.bekendmakingen = [{ ...bij, kanaal: 'post', bekendgemaaktOp, bezwaarTot }];
  rekening = new RekeningnummerWijzigen(
    opslag,
    () => nu,
    () => '0A1B2C3D-0000-4000-8000-00000000000F',
  );
  betalen = new BijstandBetalen(opslag, () => nu);
  await opslag.binnen(VLIETDORP, async (o) => {
    await o.vergrendelAanvraag('IA-1');
    const kern = { soort: 'toekenning', bedrag: centen(19_600) } as Besluitkern;
    const door = { volgnummer: 1, actor: 'u-ines', tijdstip: nu, uuid: EERSTE };
    return zetBetalingKlaar(o, bijstandsaanvraag('IA-1'), { kern }, door);
  });
});

const invoer = (rekeningnummer: string, gezien = 1) => ({ gezien, rekeningnummer });

describe('wat de consulent ziet', () => {
  it('alleen de stand en wat er kan: nooit het rekeningnummer of het bedrag (R-072)', async () => {
    const gezien = await rekening.inzien(IVO, 'IA-1');
    expect(gezien).toEqual({
      zaakkop: expect.objectContaining({ inwoner: { naam: 'Nora Synthetisch' }, rekeningnummerNodig: false }),
      aanvraag: 'IA-1',
      zaaknummer: '2027-000001',
      rekening: 1,
      stand: 'klaargezet',
      weigerreden: null,
      uiterlijk: '2027-04-12',
      dringend: false,
      afhandeling: null,
      mogelijk: 'wijzigen',
    });
    expect(Object.keys(gezien)).toEqual(CONSULENTBETALING_VELDEN);
    expect(audit()).toEqual([['u-ivo', 'raadplegen', 'inkomensrekening', 'IA-1/1', 'bijstand beoordelen']]);
  });

  it('V-I29: hoe een geweigerde betaling buiten het systeem is opgelost, want zij sluit het dossier', async () => {
    verloopt({ systeemstand: 'geweigerd', weigerreden: 'anders' });
    expect(await rekening.inzien(IVO, 'IA-1')).toMatchObject({ stand: 'geweigerd', mogelijk: null });
    const gedaan = { betaaldOp: kalenderdatum('2027-03-01'), toelichting: 'Spoedbetaling via de kas.' };
    await betalen.legBuitenHetSysteemBetaaldVast(UDO, EERSTE, gedaan);
    expect(await rekening.inzien(IVO, 'IA-1')).toMatchObject({
      stand: 'buiten het systeem betaald',
      afhandeling: gedaan,
      dringend: false,
      mogelijk: null,
    });
  });

  it('zonder betaalopdracht is er geen stand, en kan een ander nummer gewoon', async () => {
    opslag.betaalopdrachten = [];
    expect(await rekening.inzien(IVO, 'IA-1')).toMatchObject({ stand: null, uiterlijk: null, mogelijk: 'wijzigen' });
    expect(await rekening.wijzig(IVO, 'IA-1', invoer(ANDER_NUMMER))).toMatchObject({ rekening: 2, stand: null });
    expect([opslag.inkomensrekeningen.length, opslag.betaalrekeningen]).toEqual([1, []]);
  });

  it('een andere consulent, een andere gemeente en Udo krijgen "bestaat niet", met één auditregel', async () => {
    const anderen = [
      wie('u-imre', 'inkomensconsulent'),
      { ...IVO, gemeente: parseGemeente('heuvelstad', GEMEENTEN) },
      UDO,
      wie('u-ivo', 'consulent'),
    ];
    for (const medewerker of anderen) {
      const pogingen: [string, () => Promise<unknown>][] = [
        ['raadplegen geweigerd', () => rekening.inzien(medewerker, 'IA-1')],
        ['vastleggen geweigerd', () => rekening.wijzig(medewerker, 'IA-1', invoer(ANDER_NUMMER))],
        ['vastleggen geweigerd', () => rekening.vervang(medewerker, 'IA-1', invoer(ANDER_NUMMER))],
      ];
      for (const [handeling, poging] of pogingen) {
        const voor = opslag.audit.length;
        await expect(poging()).rejects.toEqual(new InkomensaanvraagNietGevonden());
        expect(
          audit()
            .slice(voor)
            .map((r) => r.slice(0, 2)),
        ).toEqual([[medewerker.id, handeling]]);
      }
    }
    expect(opslag.inkomensrekeningen).toEqual([]);
  });
});

describe('een ander nummer vóór het aanbieden', () => {
  it('laat de vrijgave vervallen, en wie het vastlegde geeft niet vrij', async () => {
    await betalen.geefVrij(UDO, EERSTE, 1);
    opslag.audit = [];
    expect(await rekening.wijzig(IVO, 'IA-1', invoer('nl20 ingb 0001 2345 67'))).toMatchObject({
      rekening: 2,
      stand: 'klaargezet',
      mogelijk: 'wijzigen',
    });
    const vastgelegd = { volgnummer: 2, rekeningnummer: ANDER_NUMMER, actor: 'u-ivo', tijdstip: nu };
    expect(opslag.inkomensrekeningen).toEqual([{ aanvraag: 'IA-1', ...vastgelegd }]);
    expect(opslag.betaalrekeningen).toEqual([{ kenmerk: EERSTE, ...vastgelegd }]);
    expect(audit()).toEqual([['u-ivo', 'vastleggen', 'inkomensrekening', 'IA-1/2', 'bijstand beoordelen']]);
    expect(JSON.stringify(opslag.audit)).not.toMatch(/INGB|ABNA|19.?600/);
    expect((await betalen.lijst({ ...UDO, id: 'u-ivo' })).betalingen).toMatchObject([
      { houdtTegen: 'eigen zaak', rekening: 2 },
    ]);
    expect(await betalen.geefVrij(UDO, EERSTE, 2)).toMatchObject({ rekeningnummer: ANDER_NUMMER });
  });

  it('een nummer dat niet klopt of hetzelfde is, en een verouderd scherm, veranderen niets', async () => {
    const gevallen: [ReturnType<typeof invoer>, Error][] = [
      [invoer('NL21INGB0001234567'), new InkomensinvoerGeweigerd('rekeningnummer klopt niet')],
      [invoer(REKENING_VAN_NORA), new InkomensinvoerGeweigerd('rekeningnummer niet veranderd')],
      [invoer(ANDER_NUMMER, 2), new InkomensstandPastNiet('rekeningnummer veranderd')],
    ];
    for (const [wat, fout] of gevallen) await expect(rekening.wijzig(IVO, 'IA-1', wat)).rejects.toEqual(fout);
    opslag.oppakkingen = [];
    await expect(rekening.wijzig(IVO, 'IA-1', invoer(ANDER_NUMMER))).rejects.toEqual(
      new InkomensstandPastNiet('nog niet opgepakt'),
    );
    expect([opslag.inkomensrekeningen, opslag.betaalrekeningen]).toEqual([[], []]);
    expect(audit().map((r) => r[1])).toEqual(Array(4).fill('vastleggen geweigerd'));
  });

  it('kan niet meer vanaf de eerste poging, en wacht op het betaalproces', async () => {
    verloopt({});
    expect(await rekening.inzien(IVO, 'IA-1')).toMatchObject({ stand: 'onbekend', mogelijk: null });
    await expect(rekening.wijzig(IVO, 'IA-1', invoer(ANDER_NUMMER))).rejects.toEqual(
      new InkomensstandPastNiet('betaling loopt al'),
    );
    opslag.bezet = true;
    await expect(rekening.wijzig(IVO, 'IA-1', invoer(ANDER_NUMMER))).rejects.toBeInstanceOf(MeldingBezet);
    expect(audit().at(-1)?.[1]).toBe('vastleggen bezet');
  });
});

describe('een vervangende opdracht', () => {
  it('V-I23 na een teruggave: zelfde besluit en bedrag, een nieuw kenmerk, en één keer', async () => {
    verloopt(TERUG);
    nu = '2027-03-08T10:00:00.000Z';
    expect(await rekening.inzien(IVO, 'IA-1')).toMatchObject({ stand: 'teruggeboekt', mogelijk: 'vervangen' });
    opslag.audit = [];
    expect(await rekening.vervang(IVO, 'IA-1', invoer(ANDER_NUMMER))).toEqual({
      zaakkop: expect.objectContaining({ rekeningnummerNodig: false }),
      aanvraag: 'IA-1',
      zaaknummer: '2027-000001',
      rekening: 2,
      stand: 'klaargezet',
      weigerreden: null,
      afhandeling: null,
      uiterlijk: '2027-04-12',
      dringend: false,
      mogelijk: 'wijzigen',
    });
    expect(opslag.betaalopdrachten.at(-1)).toEqual({
      kenmerk: TWEEDE,
      aanvraag: 'IA-1',
      besluit: 1,
      bedrag: 19_600,
      naam: 'Nora Synthetisch',
      rekeningnummer: ANDER_NUMMER,
      vervangt: EERSTE,
      actor: 'u-ivo',
      tijdstip: nu,
    });
    expect(audit()).toEqual([
      ['u-ivo', 'vastleggen', 'inkomensrekening', 'IA-1/2', 'bijstand beoordelen'],
      ['u-ivo', 'klaarzetten', 'inkomensbetaling', TWEEDE, 'bijstand beoordelen'],
    ]);
    await expect(rekening.vervang(IVO, 'IA-1', invoer(REKENING_VAN_NORA, 2))).rejects.toEqual(
      new InkomensstandPastNiet('niets te vervangen'),
    );
    // Udo ziet alleen de nieuwe. Wie haar klaarzette of het besluit vaststelde, geeft haar niet vrij.
    expect((await betalen.lijst(UDO)).betalingen.map((b) => b.kenmerk)).toEqual([TWEEDE]);
    for (const id of ['u-ivo', 'u-ines']) {
      await expect(betalen.geefVrij({ ...UDO, id }, TWEEDE, 1)).rejects.toEqual(
        new InkomensinvoerGeweigerd('eigen zaak'),
      );
    }
    expect(await betalen.geefVrij(UDO, TWEEDE, 1)).toMatchObject({ rekeningnummer: ANDER_NUMMER, bedrag: 19_600 });
  });

  it('na een teruggave mag het hetzelfde nummer zijn: dan komt er geen nieuw nummer bij de aanvraag', async () => {
    verloopt(TERUG);
    expect(await rekening.vervang(IVO, 'IA-1', invoer(REKENING_VAN_NORA))).toMatchObject({ rekening: 1 });
    expect(opslag.inkomensrekeningen).toEqual([]);
    await expect(betalen.geefVrij({ ...UDO, id: 'u-ivo' }, TWEEDE, 1)).rejects.toEqual(
      new InkomensinvoerGeweigerd('eigen zaak'),
    );
  });

  it('V-I27 na een weigering om het rekeningnummer: naar een ander nummer, en het oude kan ook daarna niet', async () => {
    verloopt(GEWEIGERD);
    const alGeweigerd = new InkomensinvoerGeweigerd('rekeningnummer al geweigerd');
    await expect(rekening.vervang(IVO, 'IA-1', invoer(REKENING_VAN_NORA))).rejects.toEqual(alGeweigerd);
    expect(await rekening.vervang(IVO, 'IA-1', invoer(ANDER_NUMMER))).toMatchObject({ stand: 'klaargezet' });
    await expect(rekening.wijzig(IVO, 'IA-1', invoer(REKENING_VAN_NORA, 2))).rejects.toEqual(alGeweigerd);
  });

  it.each([
    ['een andere reden', { systeemstand: 'geweigerd', weigerreden: 'kenmerk bekend' }],
    ['zonder reden', { systeemstand: 'geweigerd' }],
    ['onbekend', {}],
    ['aangenomen', { systeemstand: 'aangenomen' }],
    ['uitgevoerd', { systeemstand: 'uitgevoerd' }],
  ] as const)('V-I27 nooit als er misschien of zeker is betaald: %s', async (_, verloop) => {
    verloopt(verloop);
    expect(await rekening.inzien(IVO, 'IA-1')).toMatchObject({ mogelijk: null });
    await expect(rekening.vervang(IVO, 'IA-1', invoer(ANDER_NUMMER))).rejects.toEqual(
      new InkomensstandPastNiet('niets te vervangen'),
    );
    expect(opslag.betaalopdrachten).toHaveLength(1);
  });
});

it('de werkvoorraad zet een zaak waarvan het geld terugkwam weer bovenaan, tot er een vervangende opdracht is', async () => {
  const zaken = new BijstandBehandelen(opslag, new GeheugenInhoudsopslag(), () => nu);
  opslag.aanvragen.push({
    gemeente: 'vlietdorp',
    aanvraag: bijstandsaanvraag('IA-2', { datumVanOntvangst: kalenderdatum('2027-02-15') }),
  });
  opslag.toewijzingen.push({ aanvraag: 'IA-2', nummer: 1, consulent: 'u-ivo' } as never);
  const lijst = async () => (await zaken.werkvoorraad(IVO)).map((r) => [r.id, r.rekeningnummerNodig]);
  expect(await lijst()).toEqual([
    ['IA-2', false],
    ['IA-1', false],
  ]);
  verloopt(TERUG);
  expect(await lijst()).toEqual([
    ['IA-1', true],
    ['IA-2', false],
  ]);
  await rekening.vervang(IVO, 'IA-1', invoer(ANDER_NUMMER));
  expect((await lijst())[0]).toEqual(['IA-2', false]);
});
