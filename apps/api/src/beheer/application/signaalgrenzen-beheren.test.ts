import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Termijn } from '../../signaalgrens/domain/signaalgrens.js';
import { BeheerGeweigerd, GeenBeheerder, NietGevonden } from './beheerhandeling.js';
import { GeheugenBeheeropslag } from './geheugen-beheeropslag.testhulp.js';
import type { Beheerder } from './poorten.js';
import { SIGNAALGRENS_VELDEN, SignaalgrenzenBeheren } from './signaalgrenzen-beheren.js';

// R-077: de beheerder kiest vanaf hoeveel dagen een termijn op `let op` staat (ADR-0052, aanvulling 2026-12-29, deel 2), met een opslag in het geheugen. Synthetisch.
const namen = ['vlietdorp', 'heuvelstad'];
const vlietdorp = parseGemeente('vlietdorp', namen);
const heuvelstad = parseGemeente('heuvelstad', namen);
const BRAM: Beheerder = { id: 'u-bram', gemeente: vlietdorp, rollen: ['beheerder'] };
const LOTTE: Beheerder = { ...BRAM, id: 'u-lotte' };
const VANDAAG = kalenderdatum('2027-02-15');
const MAART = kalenderdatum('2027-03-01');
const ONDERZOEK = 'wmo-onderzoek';

let opslag: GeheugenBeheeropslag;
let beheer: SignaalgrenzenBeheren;

beforeEach(() => {
  opslag = new GeheugenBeheeropslag();
  opslag.nu = () => new Date('2027-02-15T09:00:00Z');
  beheer = new SignaalgrenzenBeheren(opslag, () => opslag.nu().toISOString());
  const s = opslag.stand(vlietdorp);
  s.medewerkers.push({ id: 'u-bram', naam: 'Bram Synthetisch' }, { id: 'u-lotte', naam: 'Lotte Synthetisch' });
  s.lopend[ONDERZOEK] = ['2027-01-11', '2027-01-21', '2027-02-08'].map((dag) => ({
    begindag: kalenderdatum(dag),
    aanvulling: null,
    dagenUitstel: 0,
    aantal: 1,
  }));
});

const handelingen = () => opslag.audit.map(({ regel }) => regel.handeling);
const geweigerd = async (werk: Promise<unknown>) =>
  werk.then(
    () => 'gelukt',
    (fout: unknown) => (fout instanceof BeheerGeweigerd ? fout.reden : String(fout)),
  );
const grens = async (termijn: Termijn = ONDERZOEK, wie = BRAM) => {
  const gevonden = (await beheer.bekijken(wie)).signaalgrenzen.find((g) => g.termijn === termijn);
  if (gevonden === undefined) throw new Error(`Geen signaalgrens ${termijn}`);
  return gevonden;
};

describe('de signaalgrenzen beheren (R-077)', () => {
  it('GC-273: vooraf de aantallen, dan plannen en intrekken; wie een oude stand zag, overschrijft niets', async () => {
    const wens = { dagen: 21, ingangsdag: kalenderdatum('2027-03-01') };
    const { letOpNu, letOpStraks, lopend } = await beheer.gevolgen(BRAM, ONDERZOEK, wens);
    expect([letOpNu, letOpStraks, lopend].map(String)).toEqual(['1', '2', '3']);

    const gepland = await beheer.kies(BRAM, ONDERZOEK, { ...wens, versie: 0 });
    expect(gepland).toEqual({ termijn: ONDERZOEK, nu: 14, gepland: [wens], versie: 1 });
    const ingetrokken = await beheer.trekIn(BRAM, ONDERZOEK, { ingangsdag: MAART, versie: 1 });
    expect(ingetrokken).toEqual({ termijn: ONDERZOEK, nu: 14, gepland: [], versie: 2 });

    const gisteren = { dagen: 21, ingangsdag: kalenderdatum('2027-02-14'), versie: 2 };
    expect(await geweigerd(beheer.kies(BRAM, ONDERZOEK, gisteren))).toBe('dag in het verleden');
    const alZo = { dagen: 14, ingangsdag: VANDAAG, versie: 2 };
    expect(await geweigerd(beheer.kies(BRAM, ONDERZOEK, alZo))).toBe('niets veranderd');
    const weg = { ingangsdag: MAART, versie: 2 };
    expect(await geweigerd(beheer.trekIn(BRAM, ONDERZOEK, weg))).toBe('geen geplande wijziging');
    for (const [termijn, dagen, versie] of [
      [ONDERZOEK, 6, 2],
      [ONDERZOEK, 29, 2],
      ['wmo-beslissen', 2, 0],
      ['wmo-beslissen', 11, 0],
    ] as const) {
      const buiten = beheer.kies(BRAM, termijn, { dagen, ingangsdag: MAART, versie });
      expect(await geweigerd(buiten)).toBe('dagen buiten de grenzen');
    }

    await beheer.kies(LOTTE, ONDERZOEK, { dagen: 20, ingangsdag: VANDAAG, versie: 2 });
    const oud = { dagen: 10, ingangsdag: VANDAAG, versie: 2 };
    expect(await geweigerd(beheer.kies(BRAM, ONDERZOEK, oud))).toBe('intussen gewijzigd');

    const daarna = await grens();
    expect([daarna.nu, daarna.gepland]).toEqual([20, []]);
    expect(daarna.wijzigingen.map((w) => [w.soort, w.dagen, w.ingangsdag, w.door?.naam])).toEqual([
      ['vastgelegd', 20, '2027-02-15', 'Lotte Synthetisch'],
      ['ingetrokken', null, '2027-03-01', 'Bram Synthetisch'],
      ['vastgelegd', 21, '2027-03-01', 'Bram Synthetisch'],
    ]);
  });

  it('alleen de termijnen van de domeinen die de gemeente gebruikt, elk met hun eigen aantal', async () => {
    const zonderJeugd = (await beheer.bekijken(BRAM)).signaalgrenzen;
    expect(zonderJeugd.map((g) => [g.termijn, g.nu, g.laagste, g.hoogste, g.versie])).toEqual([
      ['wmo-onderzoek', 14, 7, 28, 0],
      ['wmo-beslissen', 5, 3, 10, 0],
    ]);
    Object.assign(opslag.stand(vlietdorp).ontvangend, { jeugd: 'jeugd', inkomen: 'inkomen' });
    const alles = (await beheer.bekijken(BRAM)).signaalgrenzen;
    expect(alles.map((g) => g.termijn).slice(2)).toEqual(['jeugd-beslissen', 'inkomen-beslissen']);
  });

  it('een domein dat uit staat: niet gevonden, met een auditregel, en er verandert niets', async () => {
    const wens = { dagen: 21, ingangsdag: MAART };
    await expect(beheer.gevolgen(BRAM, 'jeugd-beslissen', wens)).rejects.toBeInstanceOf(NietGevonden);
    await expect(beheer.kies(BRAM, 'jeugd-beslissen', { ...wens, versie: 0 })).rejects.toBeInstanceOf(NietGevonden);
    await expect(beheer.trekIn(BRAM, 'jeugd-beslissen', { ...wens, versie: 0 })).rejects.toBeInstanceOf(NietGevonden);
    expect(handelingen()).toEqual([
      'signaalgrens wijzigen geweigerd',
      'signaalgrens wijzigen geweigerd',
      'geplande signaalgrens intrekken geweigerd',
    ]);
    expect(opslag.stand(vlietdorp).signaalgrenzen).toEqual([]);
  });

  it.each([['consulent'], ['teamleider'], ['inwoner']])('een %s: niets gelezen en geen auditregel', async (rol) => {
    const ander = { ...BRAM, rollen: [rol] };
    const wens = { dagen: 21, ingangsdag: MAART };
    await expect(beheer.bekijken(ander)).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.gevolgen(ander, ONDERZOEK, wens)).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.kies(ander, ONDERZOEK, { ...wens, versie: 0 })).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.trekIn(ander, ONDERZOEK, { ...wens, versie: 0 })).rejects.toBeInstanceOf(GeenBeheerder);
    expect([opslag.actoren, opslag.audit]).toEqual([[], []]);
  });

  it('kijken geeft per grens twee auditregels, de gevolgen één en een weigering één; de keuze zelf legt de database vast', async () => {
    await beheer.bekijken(BRAM);
    await beheer.gevolgen(BRAM, ONDERZOEK, { dagen: 21, ingangsdag: MAART });
    await geweigerd(beheer.kies(BRAM, ONDERZOEK, { dagen: 14, ingangsdag: MAART, versie: 0 }));
    await beheer.kies(BRAM, ONDERZOEK, { dagen: 21, ingangsdag: MAART, versie: 0 });
    expect(opslag.audit.map(({ regel }) => [regel.handeling, regel.objectId])).toEqual([
      ['raadplegen', 'wmo-onderzoek'],
      ['geschiedenis raadplegen', 'wmo-onderzoek'],
      ['raadplegen', 'wmo-beslissen'],
      ['geschiedenis raadplegen', 'wmo-beslissen'],
      ['raadplegen', 'wmo-onderzoek'],
      ['signaalgrens wijzigen geweigerd', 'wmo-onderzoek'],
    ]);
    const vast = { actor: 'u-bram', actortype: 'medewerker', objecttype: 'signaalgrens', doel: 'inrichting beheren' };
    for (const { regel } of opslag.audit) expect(regel).toMatchObject(vast);
  });

  it('duurt de lock te lang, dan verandert er niets en staat dat in de audit (LES-0015)', async () => {
    opslag.bezet = true;
    const wens = { dagen: 21, ingangsdag: MAART, versie: 0 };
    await expect(beheer.kies(BRAM, ONDERZOEK, wens)).rejects.toBeInstanceOf(MeldingBezet);
    expect(handelingen()).toEqual(['signaalgrens wijzigen bezet']);
    expect(opslag.stand(vlietdorp).signaalgrenzen).toEqual([]);
  });

  it('een andere gemeente houdt haar eigen grens', async () => {
    await beheer.kies(BRAM, ONDERZOEK, { dagen: 21, ingangsdag: VANDAAG, versie: 0 });
    const buren = await grens(ONDERZOEK, { ...BRAM, gemeente: heuvelstad });
    expect([buren.nu, buren.versie, buren.wijzigingen]).toEqual([14, 0, []]);
  });

  it('hoogstens twintig wijzigingen, met de vermelding dat er meer zijn', async () => {
    for (let versie = 0; versie < 21; versie += 1) {
      await beheer.kies(BRAM, ONDERZOEK, { dagen: versie % 2 === 0 ? 20 : 21, ingangsdag: VANDAAG, versie });
    }
    const { wijzigingen, meer } = await grens();
    expect([wijzigingen.length, meer]).toEqual([20, true]);
  });

  it('alleen de vaste velden (BE-I1)', async () => {
    const wens = { dagen: 21, ingangsdag: MAART };
    const gevolgen = await beheer.gevolgen(BRAM, ONDERZOEK, wens);
    expect(Object.keys(gevolgen)).toEqual(SIGNAALGRENS_VELDEN.gevolgen);
    await beheer.kies(BRAM, ONDERZOEK, { ...wens, versie: 0 });
    const van = await grens();
    expect(Object.keys(van).sort()).toEqual([...SIGNAALGRENS_VELDEN.grens].sort());
    expect(Object.keys(van.gepland[0] ?? {}).sort()).toEqual([...SIGNAALGRENS_VELDEN.gepland].sort());
    expect(Object.keys(van.wijzigingen[0] ?? {}).sort()).toEqual([...SIGNAALGRENS_VELDEN.wijziging].sort());
  });
});
