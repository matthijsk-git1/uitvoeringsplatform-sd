import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { GevondenBetaling, Systeemstand, Weigerreden } from '../domain/betaling.js';
import { centen } from '../domain/centen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import {
  BETALING_OM_NA_TE_GAAN_VELDEN,
  BETALING_OM_TE_KOPPELEN_VELDEN,
  BetalenHervatten,
} from './betalen-hervatten.js';
import { InkomensstandPastNiet, type Standreden } from './inkomensfouten.js';
import { BijstandBetalen, zetBetalingKlaar } from './bijstand-betalen.js';
import { bijstandsaanvraag, GeheugenInkomenswerk, REKENING_VAN_NORA } from './geheugen-inkomenswerk.testhulp.js';
import { GeenInkomensrol, type Inkomensmedewerker } from './inkomensmedewerker.js';

// R-069 Na een herstel de betalingen nagaan en het betalen weer aanzetten (docs/context/inkomen/regels.md; ADR-0049; V-I10, V-I21). Synthetische gegevens.

const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const HERSTEL = '2027-03-03T08:00:00.000Z';
const NU = '2027-03-03T10:00:00.000Z';
const KLAARGEZET = '2027-02-22T10:00:00.000Z';
const [A, B] = ['a'.repeat(32), 'b'.repeat(32)];
const UDO: Inkomensmedewerker = { id: 'u-udo', gemeente: VLIETDORP, rollen: ['uitkeringsadministrateur'] };
const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
const STOP = { id: 'BS-1', betalingenBekend: true, sinds: '2027-03-01T23:00:00.000Z', begonnenOp: HERSTEL };

let opslag: GeheugenInkomenswerk;
let hervatten: BetalenHervatten;
const audit = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);
const verloop = (kenmerk: string, systeemstand: Systeemstand | null, weigerreden: Weigerreden | null = null) =>
  (opslag.betaalverloop[kenmerk] = {
    pogingen: [{ nummer: 1, tijdstip: '2027-03-02T10:00:00.000Z', nietBekend: false }],
    systeemstand,
    weigerreden,
  });
const geweigerd = (reden: Standreden) => new InkomensstandPastNiet(reden);

/** A is van een aanvraag met haar besluit; van B is de aanvraag er nog, maar is het besluit weg. */
beforeEach(() => {
  opslag = new GeheugenInkomenswerk();
  const bij = { bedrag: centen(19_600), besluit: 1, naam: 'Nora Synthetisch', rekeningnummer: REKENING_VAN_NORA };
  for (const [aanvraag, kenmerk] of [
    ['IA-1', A],
    ['IA-2', B],
  ] as const) {
    opslag.aanvragen.push({ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag(aanvraag) });
    opslag.betaalopdrachten.push({ ...bij, aanvraag, kenmerk, vervangt: null, actor: 'u-ines', tijdstip: KLAARGEZET });
  }
  const [bekendgemaaktOp, bezwaarTot] = [kalenderdatum('2027-02-22'), kalenderdatum('2027-04-05')];
  opslag.bekendmakingen = [
    {
      aanvraag: 'IA-1',
      volgnummer: 1,
      kanaal: 'post',
      bekendgemaaktOp,
      bezwaarTot,
      actor: 'u-ivo',
      tijdstip: KLAARGEZET,
    },
  ];
  opslag.betaalstops = [STOP];
  hervatten = new BetalenHervatten(opslag, () => NU);
});

describe('inzien', () => {
  it('toont elke betaling naast wat het financiële systeem zegt, en apart die zonder besluit, met een auditregel per betaling', async () => {
    verloop(A, 'aangenomen');
    verloop(B, 'uitgevoerd');
    opslag.vergelijkingen[A] = 'nieuwe stand';
    const stil = await hervatten.inzien(UDO);
    const gelijk = { naam: 'Nora Synthetisch', rekeningnummer: REKENING_VAN_NORA, bedrag: 19_600, nagegaan: false };
    expect(stil).toEqual({
      stop: 'BS-1',
      begonnenOp: HERSTEL,
      sinds: STOP.sinds,
      wachtOp: 'betalingen nog nagaan',
      betalingen: [
        { ...gelijk, kenmerk: A, stand: 'aangenomen', vergelijking: 'nieuwe stand', zonderBesluit: false },
        { ...gelijk, kenmerk: B, stand: 'uitgevoerd', vergelijking: null, zonderBesluit: true },
      ],
      gevonden: [],
    });
    expect(Object.keys(stil?.betalingen[0] ?? {}).sort()).toEqual([...BETALING_OM_NA_TE_GAAN_VELDEN].sort());
    expect(audit()).toEqual([A, B].map((k) => ['u-udo', 'raadplegen', 'inkomensbetaling', k, 'bijstand betalen']));
  });

  it('zonder stop is er niets, en zonder de rol is er geen lijst', async () => {
    await expect(hervatten.inzien(IVO)).rejects.toBeInstanceOf(GeenInkomensrol);
    opslag.betaalstops = [];
    expect(await hervatten.inzien(UDO)).toBeNull();
    expect(audit()).toEqual([]);
  });
});

describe('nagaan en hervatten', () => {
  it('kan pas als alles is vergeleken en nagegaan, en sluit ook een eerdere stop', async () => {
    opslag.betaalstops = [{ ...STOP, id: 'BS-0' }, STOP];
    verloop(B, 'uitgevoerd');
    await expect(hervatten.hervat(UDO, 'BS-1')).rejects.toEqual(geweigerd('nog niet vergeleken'));
    opslag.vergelijkingen[A] = 'niet bekend';
    await expect(hervatten.hervat(UDO, 'BS-1')).rejects.toEqual(geweigerd('betalingen nog nagaan'));
    await hervatten.gaNa(UDO, 'BS-1', B);
    await expect(hervatten.gaNa(UDO, 'BS-1', B)).rejects.toEqual(geweigerd('niets na te gaan'));
    await expect(hervatten.gaNa(UDO, 'BS-1', A)).rejects.toEqual(geweigerd('niets na te gaan'));
    await hervatten.hervat(UDO, 'BS-1');
    expect(opslag.nagegaan).toEqual([{ stop: 'BS-1', kenmerk: B, actor: 'u-udo', tijdstip: NU }]);
    expect(opslag.hervattingen).toEqual(['BS-0', 'BS-1'].map((stop) => ({ stop, actor: 'u-udo', tijdstip: NU })));
    expect(audit().map(([, handeling, soort, id]) => [handeling, soort, id])).toEqual([
      ['betalen hervatten geweigerd', 'inkomensbetaalstop', 'BS-1'],
      ['betalen hervatten geweigerd', 'inkomensbetaalstop', 'BS-1'],
      ['nagaan na een herstel', 'inkomensbetaling', B],
      ['nagaan na een herstel geweigerd', 'inkomensbetaling', B],
      ['nagaan na een herstel geweigerd', 'inkomensbetaling', A],
      ['betalen hervatten', 'inkomensbetaalstop', 'BS-1'],
    ]);
  });

  it.each([
    [null, null, true],
    ['aangenomen', null, true],
    ['uitgevoerd', null, true],
    ['geweigerd', 'kenmerk bekend', true],
    ['geweigerd', 'anders', true],
    ['geweigerd', null, true],
    ['geweigerd', 'rekeningnummer', false],
    ['teruggeboekt', null, false],
  ] as const)('een aangeboden betaling zonder besluit met stand %s (%s): na te gaan %s', async (stand, reden, moet) => {
    verloop(B, stand, reden);
    opslag.vergelijkingen = { [A]: 'gelijk', [B]: 'gelijk' };
    expect((await hervatten.inzien(UDO))?.wachtOp).toBe(moet ? 'betalingen nog nagaan' : null);
  });

  it('kende de database de back-up niet, dan kan het betalen niet aan, ook niet als alles is nagegaan', async () => {
    opslag.betaalstops = [{ ...STOP, id: 'BS-0', betalingenBekend: false }, STOP];
    opslag.vergelijkingen = { [A]: 'gelijk', [B]: 'gelijk' };
    await expect(hervatten.hervat(UDO, 'BS-1')).rejects.toEqual(geweigerd('betalingen niet bekend'));
  });

  it('was er intussen een ander herstel, of loopt het betalen weer, dan gebeurt er niets', async () => {
    opslag.vergelijkingen = { [A]: 'gelijk', [B]: 'gelijk' };
    await expect(hervatten.hervat(UDO, 'BS-0')).rejects.toEqual(geweigerd('betalen staat niet stil'));
    await hervatten.hervat(UDO, 'BS-1');
    await expect(hervatten.hervat(UDO, 'BS-1')).rejects.toEqual(geweigerd('betalen staat niet stil'));
    expect(opslag.hervattingen).toHaveLength(1);
  });

  it('een ander dan de uitkeringsadministrateur, of een onbekende betaling: niet gevonden, met een auditregel', async () => {
    await expect(hervatten.hervat(IVO, 'BS-1')).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    await expect(hervatten.gaNa(IVO, 'BS-1', B)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    await expect(hervatten.gaNa(UDO, 'BS-1', 'c'.repeat(32))).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    expect(audit().map((r) => r[1])).toEqual([
      'betalen hervatten geweigerd',
      'nagaan na een herstel geweigerd',
      'nagaan na een herstel geweigerd',
    ]);
  });
});

it('een uitkeringsadministrateur van een andere gemeente ziet en verandert niets; de weigering staat bij de eigen gemeente', async () => {
  verloop(B, 'uitgevoerd');
  const heuvelstad = new GeheugenInkomenswerk();
  const perGemeente = new BetalenHervatten(
    { binnen: (gemeente, werk) => (gemeente === VLIETDORP ? opslag : heuvelstad).binnen(gemeente, werk) },
    () => NU,
  );
  const elders: Inkomensmedewerker = { ...UDO, gemeente: parseGemeente('heuvelstad', ['vlietdorp', 'heuvelstad']) };
  expect(await perGemeente.inzien(elders)).toBeNull();
  const nietStil = geweigerd('betalen staat niet stil');
  await expect(perGemeente.gaNa(elders, 'BS-1', B)).rejects.toEqual(nietStil);
  await expect(perGemeente.koppel(elders, 'BS-1', B, null)).rejects.toEqual(nietStil);
  await expect(perGemeente.hervat(elders, 'BS-1')).rejects.toEqual(nietStil);
  expect([opslag.nagegaan, opslag.hervattingen, opslag.betaalstops, opslag.audit]).toEqual([[], [], [STOP], []]);
  expect(heuvelstad.audit.map(({ gemeente, regel }) => [gemeente, regel.handeling])).toEqual([
    ['heuvelstad', 'nagaan na een herstel geweigerd'],
    ['heuvelstad', 'geen aanvraag na een herstel geweigerd'],
    ['heuvelstad', 'betalen hervatten geweigerd'],
  ]);
});

it('de lijst om vrij te geven waarschuwt als er al een betaling zonder besluit naar hetzelfde rekeningnummer ging', async () => {
  const lijst = async () => (await new BijstandBetalen(opslag, () => NU).lijst(UDO)).betalingen;
  expect((await lijst()).map((b) => b.eerderBetaald)).toEqual([false, false]);
  verloop(B, 'uitgevoerd');
  expect(await lijst()).toMatchObject([{ kenmerk: A, eerderBetaald: true }]);
});

it('de lijst om vrij te geven zegt dat het betalen stilstaat, tot het weer aan is', async () => {
  const staatStil = async () => (await new BijstandBetalen(opslag, () => NU).lijst(UDO)).staatStil;
  expect(await staatStil()).toBe(true);
  opslag.vergelijkingen = { [A]: 'gelijk', [B]: 'gelijk' };
  await hervatten.hervat(UDO, 'BS-1');
  expect(await staatStil()).toBe(false);
});

describe('de hele database was weg: gevonden betalingen koppelen (V-I21)', () => {
  const [C, D] = ['c'.repeat(32), 'd'.repeat(32)];
  const NUMMER = () => opslag.aanvragen[1]!.aanvraag.zaaknummer;
  const gevonden = (kenmerk: string, anders: Partial<GevondenBetaling> = {}): GevondenBetaling => ({
    kenmerk,
    naam: 'Nora Synthetisch',
    rekeningnummer: REKENING_VAN_NORA,
    bedrag: centen(19_600),
    ontvangenOp: '2027-03-01T09:00:00.000Z',
    stand: 'uitgevoerd',
    uitkomst: null,
    ...anders,
  });
  const koppel = (kenmerk = C, zaaknummer: string | null = NUMMER(), wie = UDO) =>
    hervatten.koppel(wie, 'BS-1', kenmerk, zaaknummer);

  /** De back-up is van vóór het besluit over IA-2; opdracht B was er nog niet. */
  beforeEach(() => {
    opslag.betaalopdrachten = opslag.betaalopdrachten.filter((o) => o.kenmerk === A);
    opslag.vergelijkingen = { [A]: 'gelijk' };
    for (const { aanvraag } of opslag.aanvragen) {
      opslag.personen[aanvraag.persoon] = {
        voornamen: 'Nora',
        achternaam: 'Synthetisch',
        geboortedatum: null,
      } as never;
    }
    opslag.gevonden = [gevonden(C)];
  });

  it('toont een gevonden betaling met de aanvragen die hetzelfde rekeningnummer hebben, en niet waarvoor die zijn', async () => {
    const stil = await hervatten.inzien(UDO);
    expect(stil?.wachtOp).toBe('betalingen nog koppelen');
    const mogelijk = opslag.aanvragen.map(({ aanvraag: { zaaknummer, datumVanOntvangst } }) => ({
      zaaknummer,
      datumVanOntvangst,
    }));
    expect(stil?.gevonden).toEqual([{ ...gevonden(C), uitkomst: null, mogelijk }]);
    expect(Object.keys(stil?.gevonden[0] ?? {}).sort()).toEqual([...BETALING_OM_TE_KOPPELEN_VELDEN].sort());
    expect(audit().map((r) => [r[1], r[2], r[3]])).toEqual([
      ['raadplegen', 'inkomensbetaling', A],
      ['raadplegen', 'inkomensbetaling', C],
      ['raadplegen', 'inkomensaanvraag', 'IA-1'],
      ['raadplegen', 'inkomensaanvraag', 'IA-2'],
    ]);
  });

  it('V-I21 na het koppelen staat de betaling bij de aanvraag, is ze nagegaan, en geeft een nieuw besluit geen tweede opdracht', async () => {
    await koppel();
    expect(audit().map((r) => [r[1], r[2], r[3]])).toEqual([
      ['betaling koppelen', 'inkomensaanvraag', 'IA-2'],
      ['koppelen na een herstel', 'inkomensbetaling', C],
    ]);
    const stil = await hervatten.inzien(UDO);
    expect(stil?.gevonden).toMatchObject([{ kenmerk: C, uitkomst: 'aanvraag', mogelijk: [] }]);
    expect(stil?.betalingen.find((b) => b.kenmerk === C)).toMatchObject({ zonderBesluit: true, nagegaan: true });
    const kern = { soort: 'toekenning', bedrag: centen(19_600) } as never;
    const door = { volgnummer: 1, actor: 'u-ivo', tijdstip: NU, uuid: 'e'.repeat(32) };
    const { aanvraag } = opslag.aanvragen[1]!;
    const tweede = await opslag.binnen(VLIETDORP, async (o) => {
      await o.vergrendelAanvraag(aanvraag.id);
      return zetBetalingKlaar(o, aanvraag, { kern }, door);
    });
    expect(tweede).toBeNull();
    await expect(koppel()).rejects.toEqual(geweigerd('niets na te gaan'));
    await hervatten.hervat(UDO, 'BS-1');
  });

  it('is de aanvraag er niet meer, dan kan het betalen aan, en komt er geen opdracht bij', async () => {
    await koppel(C, null);
    expect((await hervatten.inzien(UDO))?.gevonden).toMatchObject([{ uitkomst: 'geen aanvraag', mogelijk: [] }]);
    expect(opslag.betaalopdrachten.map((o) => o.kenmerk)).toEqual([A]);
    expect(audit()[0]).toEqual(['u-udo', 'geen aanvraag na een herstel', 'inkomensbetaling', C, 'bijstand betalen']);
    await hervatten.hervat(UDO, 'BS-1');
  });

  it('koppelt niet aan een onbekend nummer, aan iemand met een andere naam, of terwijl er een oudere betaling is', async () => {
    await expect(koppel(C, 'BB-2027-999999')).rejects.toEqual(geweigerd('zaaknummer onbekend'));
    opslag.gevonden = [gevonden(C, { naam: 'Piet Synthetisch' })];
    await expect(koppel()).rejects.toEqual(geweigerd('andere inwoner'));
    opslag.gevonden = [gevonden(C, { stand: 'teruggeboekt' }), gevonden(D)];
    await expect(koppel(D)).rejects.toEqual(geweigerd('eerst de oudere betaling'));
    await koppel(C);
    await koppel(D);
    expect(opslag.betaalopdrachten.map((o) => [o.kenmerk, o.vervangt])).toEqual([
      [A, null],
      [C, null],
      [D, C],
    ]);
  });

  it.each([
    ['aangenomen', null, 'gelijk', 'heeft al een betaling'],
    ['uitgevoerd', null, null, 'heeft al een betaling'],
    ['geweigerd', 'anders', null, 'heeft al een betaling'],
    ['geweigerd', 'rekeningnummer', null, null],
    ['teruggeboekt', null, null, null],
    [null, null, null, 'nog niet vergeleken'],
    [null, null, 'niet bekend', null],
  ] as const)(
    'de aanvraag heeft al een opdracht met stand %s (%s), vergelijking %s: %s',
    async (stand, reden, uitkomst, weigering) => {
      if (stand !== null) verloop(A, stand, reden);
      opslag.vergelijkingen = uitkomst === null ? {} : { [A]: uitkomst };
      const poging = koppel(C, opslag.aanvragen[0]!.aanvraag.zaaknummer);
      if (weigering !== null) return expect(poging).rejects.toEqual(geweigerd(weigering));
      await poging;
      expect(opslag.betaalopdrachten.at(-1)).toMatchObject({ kenmerk: C, aanvraag: 'IA-1', vervangt: A });
    },
  );

  it('een ander dan de uitkeringsadministrateur, of een onbekende betaling: niet gevonden, met een auditregel', async () => {
    await expect(koppel(C, NUMMER(), IVO)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    await expect(koppel(D)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    expect(audit().map((r) => r[1])).toEqual(Array(2).fill('koppelen na een herstel geweigerd'));
  });
});
