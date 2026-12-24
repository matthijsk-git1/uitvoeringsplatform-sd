import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { CorrectieInzien, CorrectieVragen } from './correctie-vragen.js';
import { EigenVerslagInzien } from './eigen-verslag-inzien.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { TESTBSN_A, TESTBSN_ANDERE_GEMEENTE, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';

// Randgevallen bij correctie vragen en inzien (R-017; ADR-0029). Gemeente Vlietdorp; ID's synthetisch [A].
// M-1 is van P-1 (Kees), V-1 versie 1 is verstrekt. M-2 is van P-1 met verslag V-2. P-2 (Marieke) is geen
// cliënt bij M-1.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const MARIEKE = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };
/** Een inwoner die nog geen persoon is in de gemeente: de audit noemt de inlog (ADR-0025, aanvulling 2026-11-12). */
const ONBEKEND = { id: 'u-onbekend', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_ANDERE_GEMEENTE) };

const onderwerp = (letter: Onderwerp['letter']): Onderwerp => ({
  letter,
  inhoud: `Synthetisch: onderwerp ${letter}`,
  nietVanToepassingReden: null,
  herkomst: null,
});

function opzet() {
  const opslag = new GeheugenVerslagopslag();
  opslag.verslagen.set('M-1', 'V-1').set('M-2', 'V-2');
  opslag.versies.set('V-1', [
    { versie: 1, verstrektOp: '2026-10-26T09:00:00.000Z', verstrektAan: 'P-1', onderwerpen: LETTERS.map(onderwerp) },
  ]);
  const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
  const portaal: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => personen[bsn],
    rollenBij: async (_g, melding, persoon) =>
      ['M-1', 'M-2'].includes(melding) && persoon === 'P-1' ? ['cliënt'] : [],
    zaak: async () => undefined,
    meldingenAlsCliënt: async () => [],
  };
  let nr = 0;
  return {
    opslag,
    vragen: new CorrectieVragen(
      portaal,
      opslag,
      () => '2026-10-28T10:00:00.000Z',
      () => `CV-${++nr}`,
    ),
    inzien: new CorrectieInzien(portaal, opslag),
    verslag: new EigenVerslagInzien(portaal, opslag, { schrijf: async () => undefined }),
  };
}

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

const regels = (opslag: GeheugenVerslagopslag) => opslag.audit.map((a) => a.regel);

describe('correctie vragen: randgevallen (R-017)', () => {
  it('niet de cliënt: 404 met correctie vragen geweigerd op het verslag; geen verzoek en geen taak', async () => {
    const { opslag, vragen } = opzet();

    const weigering = await fout(vragen.vragen(MARIEKE, 'M-1', { tekst: 'Ik woon samen.' }));

    expect(statusVoorWeigering(weigering)).toBe(404);
    expect(opslag.correctieverzoeken).toEqual([]);
    expect(opslag.taken).toEqual([]);
    expect(regels(opslag).map((r) => [r.actor, r.actortype, r.handeling, r.objecttype, r.objectId, r.doel])).toEqual([
      ['P-2', 'persoon', 'correctie vragen geweigerd', 'verslag', 'V-1', 'eigen zaak volgen'],
    ]);
  });

  it('een inwoner zonder persoon in de gemeente: 404, de auditregel noemt de inlog met actortype inlog', async () => {
    const { opslag, vragen } = opzet();

    expect(statusVoorWeigering(await fout(vragen.vragen(ONBEKEND, 'M-1', { tekst: 'Ik woon samen.' })))).toBe(404);
    expect(opslag.correctieverzoeken).toEqual([]);
    expect(regels(opslag).map((r) => [r.actor, r.actortype, r.handeling, r.objectId])).toEqual([
      ['u-onbekend', 'inlog', 'correctie vragen geweigerd', 'V-1'],
    ]);
  });

  it('een lege tekst: 422 met een auditregel; de tekst staat nergens in de audit of de fout', async () => {
    const { opslag, vragen } = opzet();

    const leeg = await fout(vragen.vragen(KEES, 'M-1', { tekst: '   ' }));
    const teLang = await fout(vragen.vragen(KEES, 'M-1', { tekst: `Geheim ${'x'.repeat(2_000)}` }));

    expect(statusVoorWeigering(leeg)).toBe(422);
    expect(statusVoorWeigering(teLang)).toBe(422);
    expect(String(teLang)).not.toContain('Geheim');
    expect(JSON.stringify(opslag.audit)).not.toContain('Geheim');
    expect(opslag.correctieverzoeken).toEqual([]);
    expect(regels(opslag).map((r) => r.handeling)).toEqual([
      'correctie vragen geweigerd',
      'correctie vragen geweigerd',
    ]);
  });

  it('zonder verstrekte versie: 404, ook al is er een verslag', async () => {
    const { opslag, vragen } = opzet();

    expect(statusVoorWeigering(await fout(vragen.vragen(KEES, 'M-2', { tekst: 'x' })))).toBe(404);
    expect(regels(opslag).map((r) => [r.objecttype, r.objectId])).toEqual([['verslag', 'V-2']]);
  });

  it('een tweede verzoek mag: elk met een eigen taak (keuze 1 van het plan D2b)', async () => {
    const { opslag, vragen } = opzet();

    await vragen.vragen(KEES, 'M-1', { tekst: 'Ik woon samen.' });
    await vragen.vragen(KEES, 'M-1', { tekst: 'Mijn dochter helpt twee keer per week.' });

    expect(opslag.correctieverzoeken.map((v) => [v.id, v.versie])).toEqual([
      ['CV-1', 1],
      ['CV-2', 1],
    ]);
    expect(opslag.taken.map((t) => t.correctieverzoek)).toEqual(['CV-1', 'CV-2']);
  });
});

describe('hetzelfde correctieverzoek nog een keer (GC-207; RG13, ADR-0046)', () => {
  const INZENDING = '3f2c1a90-7c55-4c1e-9a53-0d8f1f6f2b11';
  const invoer = (tekst = 'Ik woon samen.', inzending: string | undefined = INZENDING) => ({ tekst, inzending });

  it('GC-207: hetzelfde antwoord, geen tweede verzoek of taak, en een eigen auditregel; een andere tekst geweigerd', async () => {
    const { opslag, vragen } = opzet();
    const eerste = await vragen.vragen(KEES, 'M-1', invoer());
    opslag.audit = [];

    expect(await vragen.vragen(KEES, 'M-1', invoer('  Ik woon samen. '))).toEqual(eerste);

    expect(opslag.correctieverzoeken).toHaveLength(1);
    expect(opslag.taken).toHaveLength(1);
    expect(regels(opslag).map((r) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel])).toEqual([
      ['P-1', 'correctie vragen herhaald', 'verslag', 'V-1', 'eigen zaak volgen'],
    ]);

    opslag.audit = [];
    const geweigerd = await fout(vragen.vragen(KEES, 'M-1', invoer('Ik woon in een ander huis.')));
    expect(geweigerd).toMatchObject({ reden: 'al ontvangen' });
    expect(regels(opslag).map((r) => [r.handeling, r.objectId])).toEqual([['correctie vragen geweigerd', 'V-1']]);
    expect(opslag.correctieverzoeken.map((v) => v.tekst)).toEqual(['Ik woon samen.']);
  });

  it('het antwoord raakte kwijt en intussen is er versie 2: het eerste verzoek telt, een nieuw verzoek op versie 1 niet', async () => {
    const { opslag, vragen } = opzet();
    const eerste = await vragen.vragen(KEES, 'M-1', { ...invoer(), versie: 1 });
    const versies = opslag.versies.get('V-1') ?? [];
    opslag.versies.set('V-1', [...versies, { ...versies[0]!, versie: 2, verstrektOp: '2026-10-28T09:00:00.000Z' }]);

    expect(await vragen.vragen(KEES, 'M-1', { ...invoer(), versie: 1 })).toEqual(eerste);

    const nieuw = { ...invoer('Iets anders.', '9b2f7c10-1c5e-4f0a-8d4e-2a6b9c3d5e77'), versie: 1 };
    expect(await fout(vragen.vragen(KEES, 'M-1', nieuw))).toMatchObject({ reden: 'verslag veranderd' });
    expect(opslag.correctieverzoeken).toHaveLength(1);
  });

  it('dezelfde tekst na het lezen van versie 2 is een ander verzoek: 409, zodat het niet ongemerkt verdwijnt', async () => {
    const { opslag, vragen } = opzet();
    await vragen.vragen(KEES, 'M-1', { ...invoer(), versie: 1 });
    const versies = opslag.versies.get('V-1') ?? [];
    opslag.versies.set('V-1', [...versies, { ...versies[0]!, versie: 2, verstrektOp: '2026-10-28T09:00:00.000Z' }]);
    opslag.audit = [];

    const geweigerd = await fout(vragen.vragen(KEES, 'M-1', { ...invoer(), versie: 2 }));

    expect(geweigerd).toMatchObject({ reden: 'al ontvangen' });
    expect(regels(opslag).map((r) => [r.handeling, r.objectId])).toEqual([['correctie vragen geweigerd', 'V-1']]);
    expect(opslag.correctieverzoeken).toHaveLength(1);
  });

  it('een andere tekst: 409, niets gewijzigd, met een auditregel; de tekst staat niet in de audit', async () => {
    const { opslag, vragen } = opzet();
    await vragen.vragen(KEES, 'M-1', invoer());
    opslag.audit = [];

    expect(statusVoorWeigering(await fout(vragen.vragen(KEES, 'M-1', invoer('Geheim: iets anders'))))).toBe(409);

    expect(opslag.correctieverzoeken.map((v) => v.tekst)).toEqual(['Ik woon samen.']);
    expect(regels(opslag).map((r) => [r.handeling, r.objectId])).toEqual([['correctie vragen geweigerd', 'V-1']]);
    expect(JSON.stringify(opslag.audit)).not.toContain('Geheim');
  });

  it('de sleutel van een verzoek bij een andere melding of van een ander: dezelfde 409', async () => {
    const { opslag, vragen } = opzet();
    await vragen.vragen(KEES, 'M-1', invoer());
    const eigen = await fout(vragen.vragen(KEES, 'M-1', invoer('anders')));
    const eerste = opslag.correctieverzoeken[0];
    if (eerste === undefined) throw new Error('Geen verzoek');
    for (const anders of [{ persoon: 'P-2' }, { verslag: 'V-2' }]) {
      opslag.correctieverzoeken = [{ ...eerste, ...anders }];
      expect(await fout(vragen.vragen(KEES, 'M-1', invoer()))).toEqual(eigen);
    }
  });

  it('wie de cliënt niet is, krijgt 404, ook met de sleutel van een bestaand verzoek', async () => {
    const { vragen } = opzet();
    await vragen.vragen(KEES, 'M-1', invoer());
    expect(statusVoorWeigering(await fout(vragen.vragen(MARIEKE, 'M-1', invoer())))).toBe(404);
  });
});

describe('correctie inzien en het verslag in het portaal (R-017)', () => {
  it('een verzoek bij een andere melding bestaat hier niet: 404 met raadplegen geweigerd op de melding', async () => {
    const { opslag, vragen, inzien } = opzet();
    await vragen.vragen(KEES, 'M-1', { tekst: 'Ik woon samen.' });
    opslag.audit = [];

    expect(statusVoorWeigering(await fout(inzien.inzien(KEES, 'M-2', 'CV-1')))).toBe(404);
    expect(regels(opslag).map((r) => [r.handeling, r.objecttype, r.objectId])).toEqual([
      ['raadplegen geweigerd', 'melding', 'M-2'],
    ]);
  });

  it('niet de cliënt: 404 met raadplegen geweigerd op het verzoek', async () => {
    const { opslag, vragen, inzien } = opzet();
    await vragen.vragen(KEES, 'M-1', { tekst: 'Ik woon samen.' });
    opslag.audit = [];

    expect(statusVoorWeigering(await fout(inzien.inzien(MARIEKE, 'M-1', 'CV-1')))).toBe(404);
    expect(regels(opslag).map((r) => [r.actor, r.actortype, r.handeling, r.objecttype, r.objectId])).toEqual([
      ['P-2', 'persoon', 'raadplegen geweigerd', 'correctieverzoek', 'CV-1'],
    ]);
  });

  it('een inwoner zonder persoon in de gemeente: 404, de auditregel noemt de inlog met actortype inlog', async () => {
    const { opslag, vragen, inzien } = opzet();
    await vragen.vragen(KEES, 'M-1', { tekst: 'Ik woon samen.' });
    opslag.audit = [];

    expect(statusVoorWeigering(await fout(inzien.inzien(ONBEKEND, 'M-1', 'CV-1')))).toBe(404);
    expect(regels(opslag).map((r) => [r.actor, r.actortype, r.handeling, r.objectId])).toEqual([
      ['u-onbekend', 'inlog', 'raadplegen geweigerd', 'CV-1'],
    ]);
  });

  it('het verslag noemt de verzoeken met hun status, zonder tekst', async () => {
    const { vragen, verslag } = opzet();
    await vragen.vragen(KEES, 'M-1', { tekst: 'Ik woon samen.' });

    const gezien = await verslag.inzien(KEES, 'M-1');

    expect(gezien.correctieverzoeken).toEqual([
      { id: 'CV-1', versie: 1, ingediendOp: '2026-10-28T10:00:00.000Z', status: 'open', nieuweVersie: null },
    ]);
    expect(JSON.stringify(gezien)).not.toContain('Ik woon samen.');
  });
});
