import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Systeemstand, Weigerreden } from '../domain/betaling.js';
import { centen } from '../domain/centen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BETALING_OM_NA_TE_GAAN_VELDEN, BetalenHervatten } from './betalen-hervatten.js';
import { InkomensstandPastNiet, type Standreden } from './bijstand-beoordelen.js';
import { BijstandBetalen } from './bijstand-betalen.js';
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
const STOP = { id: 'BS-1', journaalBekend: true, sinds: '2027-03-01T23:00:00.000Z', begonnenOp: HERSTEL };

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
    opslag.betaalstops = [{ ...STOP, id: 'BS-0', journaalBekend: false }, STOP];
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

it('de lijst om vrij te geven waarschuwt als er al een betaling zonder besluit naar hetzelfde rekeningnummer ging', async () => {
  const lijst = () => new BijstandBetalen(opslag, () => NU).lijst(UDO);
  expect((await lijst()).map((b) => b.eerderBetaald)).toEqual([false, false]);
  verloop(B, 'uitgevoerd');
  expect(await lijst()).toMatchObject([{ kenmerk: A, eerderBetaald: true }]);
});
