import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { Controle } from '../../controle/domain/controle.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { BeheerGeweigerd, GeenBeheerder } from './beheerhandeling.js';
import { CONTROLE_VELDEN, ControlesBeheren } from './controles-beheren.js';
import { GeheugenBeheeropslag } from './geheugen-beheeropslag.testhulp.js';
import type { Beheerder } from './poorten.js';

// R-078: de beheerder zet een controle aan (ADR-0052, aanvulling 2026-12-29, deel 3), met een opslag in het geheugen. Synthetisch.
const namen = ['vlietdorp', 'heuvelstad'];
const vlietdorp = parseGemeente('vlietdorp', namen);
const heuvelstad = parseGemeente('heuvelstad', namen);
const LOTTE: Beheerder = { id: 'u-lotte', gemeente: heuvelstad, rollen: ['beheerder'] };
const BRAM: Beheerder = { ...LOTTE, id: 'u-bram' };
const VANDAAG = kalenderdatum('2027-02-15');
const MAART = kalenderdatum('2027-03-01');

let opslag: GeheugenBeheeropslag;
let beheer: ControlesBeheren;

beforeEach(() => {
  opslag = new GeheugenBeheeropslag();
  opslag.nu = () => new Date('2027-02-15T09:00:00Z');
  beheer = new ControlesBeheren(opslag, () => opslag.nu().toISOString());
  const s = opslag.stand(heuvelstad);
  s.medewerkers.push({ id: 'u-bram', naam: 'Bram Synthetisch' }, { id: 'u-lotte', naam: 'Lotte Synthetisch' });
  s.controles.push({ volgnummer: 1, controle: 'toets', geldtVan: kalenderdatum('2027-01-04'), aan: false });
  s.aangebodenPerToets.push({ metToets: false, aantal: 3 });
});

const handelingen = () => opslag.audit.map(({ regel }) => regel.handeling);
const geweigerd = async (werk: Promise<unknown>) =>
  werk.then(
    () => 'gelukt',
    (fout: unknown) => (fout instanceof BeheerGeweigerd ? fout.reden : String(fout)),
  );
const overzicht = async (controle: Controle = 'toets', wie = LOTTE) => {
  const gevonden = (await beheer.bekijken(wie)).controles.find((c) => c.controle === controle);
  if (gevonden === undefined) throw new Error(`Geen controle ${controle}`);
  return gevonden;
};

describe('de controles beheren (R-078)', () => {
  it('GC-276: vooraf het aantal, dan aanzetten; wie een oude stand zag, overschrijft niets', async () => {
    const vanaf = kalenderdatum('2027-03-01');
    const { vervalt } = await beheer.gevolgen(LOTTE, 'toets', vanaf);
    expect(String(vervalt)).toBe('3');

    const gepland = await beheer.zetAan(LOTTE, 'toets', { ingangsdag: vanaf, versie: 1 });
    expect(gepland).toEqual({
      controle: 'toets',
      aan: false,
      gepland: [{ ingangsdag: '2027-03-01', aan: true }],
      versie: 2,
    });

    const gisteren = { ingangsdag: kalenderdatum('2027-02-14'), versie: 2 };
    expect(await geweigerd(beheer.zetAan(LOTTE, 'toets', gisteren))).toBe('dag in het verleden');
    const later = { ingangsdag: kalenderdatum('2027-04-01'), versie: 2 };
    expect(await geweigerd(beheer.zetAan(LOTTE, 'toets', later))).toBe('niets veranderd');

    await beheer.zetAan(BRAM, 'toets', { ingangsdag: VANDAAG, versie: 2 });
    const oud = { ingangsdag: kalenderdatum('2027-02-20'), versie: 2 };
    expect(await geweigerd(beheer.zetAan(LOTTE, 'toets', oud))).toBe('intussen gewijzigd');

    const daarna = await overzicht();
    expect(daarna.aan).toBe(true);
    expect(daarna.wijzigingen.map((w) => [w.soort, w.aan, w.ingangsdag, w.door?.naam ?? null])).toEqual([
      ['vastgelegd', true, '2027-02-15', 'Bram Synthetisch'],
      ['vastgelegd', true, '2027-03-01', 'Lotte Synthetisch'],
      ['beginstand', false, '2027-01-04', null],
    ]);
  });

  it('alle drie de controles, en zonder vastlegging staan ze aan', async () => {
    const { controles } = await beheer.bekijken(LOTTE);
    expect(controles.map((c) => [c.controle, c.aan, c.versie])).toEqual([
      ['toets', false, 1],
      ['andere-vaststeller', true, 0],
      ['alleen-voor-jezelf', true, 0],
    ]);
  });

  it('er is geen handeling om een controle uit te zetten of een geplande in te trekken: dat vraagt een tweede persoon', () => {
    const handelingenVanDeBeheerder = Object.getOwnPropertyNames(ControlesBeheren.prototype);
    expect(handelingenVanDeBeheerder.sort()).toEqual(['bekijken', 'constructor', 'gevolgen', 'vandaag', 'zetAan']);
  });

  it.each([['consulent'], ['teamleider'], ['inwoner']])('een %s: niets gelezen en geen auditregel', async (rol) => {
    const ander = { ...LOTTE, rollen: [rol] };
    await expect(beheer.bekijken(ander)).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.gevolgen(ander, 'toets', MAART)).rejects.toBeInstanceOf(GeenBeheerder);
    const wens = { ingangsdag: MAART, versie: 1 };
    await expect(beheer.zetAan(ander, 'toets', wens)).rejects.toBeInstanceOf(GeenBeheerder);
    expect([opslag.actoren, opslag.audit]).toEqual([[], []]);
  });

  it('kijken geeft per controle twee auditregels, de gevolgen één en een weigering één; het aanzetten legt de database vast', async () => {
    await beheer.bekijken(LOTTE);
    await beheer.gevolgen(LOTTE, 'toets', MAART);
    await geweigerd(beheer.gevolgen(LOTTE, 'andere-vaststeller', MAART));
    await beheer.zetAan(LOTTE, 'toets', { ingangsdag: MAART, versie: 1 });
    expect(opslag.audit.map(({ regel }) => [regel.handeling, regel.objectId])).toEqual([
      ['raadplegen', 'toets'],
      ['geschiedenis raadplegen', 'toets'],
      ['raadplegen', 'andere-vaststeller'],
      ['geschiedenis raadplegen', 'andere-vaststeller'],
      ['raadplegen', 'alleen-voor-jezelf'],
      ['geschiedenis raadplegen', 'alleen-voor-jezelf'],
      ['raadplegen', 'toets'],
      ['controle aanzetten geweigerd', 'andere-vaststeller'],
    ]);
    const vast = { actor: 'u-lotte', actortype: 'medewerker', objecttype: 'controle', doel: 'inrichting beheren' };
    for (const { regel } of opslag.audit) expect(regel).toMatchObject(vast);
  });

  it('duurt de lock te lang, dan verandert er niets en staat dat in de audit (LES-0015)', async () => {
    opslag.bezet = true;
    await expect(beheer.zetAan(LOTTE, 'toets', { ingangsdag: MAART, versie: 1 })).rejects.toBeInstanceOf(MeldingBezet);
    expect(handelingen()).toEqual(['controle aanzetten bezet']);
    expect(opslag.stand(heuvelstad).controles).toHaveLength(1);
  });

  it('een andere gemeente houdt haar eigen controles', async () => {
    const buren = await overzicht('toets', { ...LOTTE, gemeente: vlietdorp });
    expect([buren.aan, buren.versie, buren.wijzigingen]).toEqual([true, 0, []]);
  });

  it('hoogstens twintig wijzigingen, met de vermelding dat er meer zijn', async () => {
    const { controles } = opslag.stand(heuvelstad);
    for (let volgnummer = 2; volgnummer <= 21; volgnummer += 1) {
      controles.push({ volgnummer, controle: 'toets', geldtVan: VANDAAG, aan: volgnummer % 2 === 0 });
    }
    const { wijzigingen, meer } = await overzicht();
    expect([wijzigingen.length, meer]).toEqual([20, true]);
  });

  it('alleen de vaste velden (BE-I1)', async () => {
    const gevolgen = await beheer.gevolgen(LOTTE, 'toets', MAART);
    expect(Object.keys(gevolgen)).toEqual(CONTROLE_VELDEN.gevolgen);
    await beheer.zetAan(LOTTE, 'toets', { ingangsdag: MAART, versie: 1 });
    const van = await overzicht();
    expect(Object.keys(van).sort()).toEqual([...CONTROLE_VELDEN.controle].sort());
    expect(Object.keys(van.gepland[0] ?? {}).sort()).toEqual([...CONTROLE_VELDEN.gepland].sort());
    expect(Object.keys(van.wijzigingen[0] ?? {}).sort()).toEqual([...CONTROLE_VELDEN.wijziging].sort());
  });
});
