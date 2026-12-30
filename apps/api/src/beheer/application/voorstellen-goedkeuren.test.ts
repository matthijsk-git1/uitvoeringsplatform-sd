import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { Controle } from '../../controle/domain/controle.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Voorstelwens } from '../domain/voorstel.js';
import { BeheerGeweigerd, GeenBeheerder, NietGevonden } from './beheerhandeling.js';
import { ControlesBeheren } from './controles-beheren.js';
import { GeheugenBeheeropslag } from './geheugen-beheeropslag.testhulp.js';
import type { Beheerder } from './poorten.js';
import { VOORSTELVELDEN } from './voorstelbeeld.js';
import { BEOORDEELVELDEN, VoorstellenGoedkeuren } from './voorstellen-goedkeuren.js';

// R-079: een beheerder stelt voor, een goedkeurder beslist (ADR-0052, aanvulling 2026-12-29, deel 4), met een opslag in het geheugen. Synthetisch.
const namen = ['vlietdorp', 'heuvelstad'];
const vlietdorp = parseGemeente('vlietdorp', namen);
const heuvelstad = parseGemeente('heuvelstad', namen);
const BRAM: Beheerder = { id: 'u-bram', gemeente: vlietdorp, rollen: ['beheerder'] };
const LOTTE: Beheerder = { ...BRAM, id: 'u-lotte' };
const GIJS: Beheerder = { ...BRAM, id: 'u-gijs', rollen: ['goedkeurder'] };
const WAAROM = 'Synthetisch: de proef met de toets is afgelopen.';
const MAART = kalenderdatum('2027-03-01');

let opslag: GeheugenBeheeropslag;
let beheer: ControlesBeheren;
let goedkeuren: VoorstellenGoedkeuren;

const opDag = (dag: string) => {
  opslag.nu = () => new Date(`${dag}T09:00:00Z`);
};
beforeEach(() => {
  opslag = new GeheugenBeheeropslag();
  opDag('2027-02-15');
  beheer = new ControlesBeheren(opslag, () => opslag.nu().toISOString());
  goedkeuren = new VoorstellenGoedkeuren(opslag, () => opslag.nu().toISOString());
  const s = opslag.stand(vlietdorp);
  s.medewerkers.push({ id: 'u-bram', naam: 'Bram Synthetisch' }, { id: 'u-gijs', naam: 'Gijs Synthetisch' });
  s.aangebodenPerToets.push({ metToets: true, aantal: 2 }, { metToets: false, aantal: 7 });
});

const uitzetten = (controle: Controle = 'toets', ingangsdag = MAART): Voorstelwens => ({
  controle,
  soort: 'uitzetten',
  ingangsdag,
});
const stelVoor = (wens = uitzetten(), wie = BRAM, versie = 0) =>
  beheer.stelVoor(wie, { ...wens, versie, waarom: WAAROM });
const geweigerd = async (werk: Promise<unknown>) =>
  werk.then(
    () => 'gelukt',
    (fout: unknown) => (fout instanceof BeheerGeweigerd ? fout.reden : String(fout)),
  );
const overzicht = async (controle: Controle = 'toets') => {
  const gevonden = (await beheer.bekijken(LOTTE)).controles.find((c) => c.controle === controle);
  if (gevonden === undefined) throw new Error(`Geen controle ${controle}`);
  return gevonden;
};
const aanOp = async (dag: string) => {
  opDag(dag);
  return (await overzicht()).aan;
};

describe('voorstellen en goedkeuren (R-079)', () => {
  it('GC-279: zonder goedkeuring verandert er niets; na goedkeuring gaat de toets uit op de ingangsdag', async () => {
    const { vervalt, eenPersoon } = await beheer.voorstelgevolgen(BRAM, uitzetten());
    expect([String(vervalt), eenPersoon]).toEqual(['2', false]);
    const { aan, gepland, voorstel } = await stelVoor();
    expect([aan, gepland, voorstel?.status]).toEqual([true, [], 'open']);
    expect(await aanOp('2027-03-01')).toBe(true);
    opDag('2027-02-15');

    const bramMetBeideRollen = { ...BRAM, rollen: ['beheerder', 'goedkeurder'] };
    expect((await goedkeuren.bekijken(bramMetBeideRollen)).open.map((v) => v.eigen)).toEqual([true]);
    expect(await geweigerd(goedkeuren.keurGoed(bramMetBeideRollen, 1))).toBe('eigen voorstel');

    const { open } = await goedkeuren.bekijken(GIJS);
    expect(open).toMatchObject([
      {
        nummer: 1,
        controle: 'toets',
        soort: 'uitzetten',
        ingangsdag: '2027-03-01',
        waarom: WAAROM,
        door: { id: 'u-bram', naam: 'Bram Synthetisch' },
        aan: true,
        gevolgen: { vervalt: 2, eenPersoon: false, weerAan: null },
        eigen: false,
      },
    ]);
    const goedgekeurd = await goedkeuren.keurGoed(GIJS, 1);
    expect(goedgekeurd).toMatchObject({ status: 'goedgekeurd', afgehandeld: { door: { id: 'u-gijs' }, reden: null } });
    expect(await aanOp('2027-02-28')).toBe(true);
    expect(await aanOp('2027-03-01')).toBe(false);
    expect(await geweigerd(goedkeuren.keurGoed(GIJS, 1))).toBe('al afgehandeld');
    expect((await overzicht()).wijzigingen[0]).toMatchObject({
      aan: false,
      door: { id: 'u-gijs' },
      voorstel: { door: { id: 'u-bram', naam: 'Bram Synthetisch' }, waarom: WAAROM },
    });
  });

  it('afwijzen vraagt een reden, en die ziet de beheerder', async () => {
    await stelVoor();
    expect(await geweigerd(goedkeuren.wijsAf(GIJS, 1, '  '))).toBe('reden ongeldig');
    await goedkeuren.wijsAf(GIJS, 1, ' Synthetisch: eerst overleggen. ');
    const { aan, voorstel, versie } = await overzicht();
    expect([aan, versie, voorstel?.status, voorstel?.afgehandeld?.reden]).toEqual([
      true,
      0,
      'afgewezen',
      'Synthetisch: eerst overleggen.',
    ]);
    expect((await stelVoor()).voorstel).toMatchObject({ nummer: 2, status: 'open' });
  });

  it('een collega trekt het voorstel in; daarna valt er niets meer goed te keuren', async () => {
    await stelVoor();
    expect((await beheer.trekVoorstelIn(LOTTE, 1)).voorstel?.status).toBe('ingetrokken');
    expect(await geweigerd(goedkeuren.keurGoed(GIJS, 1))).toBe('al afgehandeld');
    expect(await geweigerd(beheer.trekVoorstelIn(BRAM, 1))).toBe('al afgehandeld');
  });

  it('een goedgekeurde "uit" die nog moet ingaan, trekt een beheerder zelf in; een geplande "aan" niet', async () => {
    await stelVoor();
    await goedkeuren.keurGoed(GIJS, 1);
    const april = kalenderdatum('2027-04-01');
    const { gepland, versie } = await beheer.zetAan(BRAM, 'toets', { ingangsdag: april, versie: 1 });
    expect(gepland).toEqual([
      { ingangsdag: '2027-03-01', aan: false, intrekken: 'direct' },
      { ingangsdag: '2027-04-01', aan: true, intrekken: 'voorstel' },
    ]);
    const weg = (ingangsdag: typeof april) => beheer.trekIn(LOTTE, 'toets', { ingangsdag, versie });
    expect(await geweigerd(weg(april))).toBe('goedkeuring nodig');
    expect((await weg(MAART)).aan).toBe(true);
    expect(await geweigerd(weg(MAART))).toBe('intussen gewijzigd');
    expect(await aanOp('2027-03-15')).toBe(true);
  });

  it('ook een geplande "aan" intrekken gaat met een voorstel', async () => {
    const s = opslag.stand(vlietdorp);
    s.controles.push(
      { volgnummer: 1, controle: 'toets', geldtVan: kalenderdatum('2027-01-04'), aan: false },
      { volgnummer: 2, controle: 'toets', geldtVan: MAART, aan: true },
    );
    await stelVoor({ controle: 'toets', soort: 'intrekken', ingangsdag: MAART }, BRAM, 2);
    await goedkeuren.keurGoed(GIJS, 1);
    expect(await aanOp('2027-03-15')).toBe(false);
  });

  it('elke weigering en elke raadpleging staat in de audit, met het doel van wie het deed; de wijziging legt de database vast', async () => {
    await stelVoor();
    await geweigerd(stelVoor());
    await goedkeuren.bekijken(GIJS);
    await geweigerd(goedkeuren.wijsAf(GIJS, 1, ''));
    await expect(goedkeuren.keurGoed(GIJS, 9)).rejects.toBeInstanceOf(NietGevonden);
    await goedkeuren.keurGoed(GIJS, 1);
    await geweigerd(beheer.trekVoorstelIn(LOTTE, 1));
    expect(opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel])).toEqual([
      ['u-bram', 'voorstellen geweigerd', 'controle', 'toets', 'inrichting beheren'],
      ['u-gijs', 'raadplegen', 'voorstel', 'overzicht', 'inrichting goedkeuren'],
      ['u-gijs', 'raadplegen', 'voorstel', '1', 'inrichting goedkeuren'],
      ['u-gijs', 'afwijzen geweigerd', 'voorstel', '1', 'inrichting goedkeuren'],
      ['u-gijs', 'goedkeuren geweigerd', 'voorstel', '9', 'inrichting goedkeuren'],
      ['u-lotte', 'voorstel intrekken geweigerd', 'voorstel', '1', 'inrichting beheren'],
    ]);
  });

  it.each([['beheerder'], ['consulent'], ['besluitvormer'], ['inwoner']])(
    'een %s keurt niets goed: niets gelezen en geen auditregel',
    async (rol) => {
      const ander = { ...GIJS, rollen: [rol] };
      await expect(goedkeuren.bekijken(ander)).rejects.toBeInstanceOf(GeenBeheerder);
      await expect(goedkeuren.keurGoed(ander, 1)).rejects.toBeInstanceOf(GeenBeheerder);
      await expect(goedkeuren.wijsAf(ander, 1, 'Synthetisch')).rejects.toBeInstanceOf(GeenBeheerder);
      expect([opslag.actoren, opslag.audit]).toEqual([[], []]);
    },
  );

  it('een goedkeurder beheert niets: niets gelezen en geen auditregel', async () => {
    await expect(beheer.bekijken(GIJS)).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(stelVoor(uitzetten(), GIJS)).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.trekVoorstelIn(GIJS, 1)).rejects.toBeInstanceOf(GeenBeheerder);
    expect([opslag.actoren, opslag.audit]).toEqual([[], []]);
  });

  it('een andere gemeente ziet het voorstel niet en keurt het niet goed', async () => {
    await stelVoor();
    const buur = { ...GIJS, gemeente: heuvelstad };
    expect(await goedkeuren.bekijken(buur)).toEqual({ open: [], eerder: [], meer: false });
    await expect(goedkeuren.keurGoed(buur, 1)).rejects.toBeInstanceOf(NietGevonden);
  });

  it('open is er per controle hoogstens één, wat het eerst ingaat bovenaan; de rest staat eronder, hoogstens twintig', async () => {
    await stelVoor(uitzetten('andere-vaststeller', kalenderdatum('2027-04-01')));
    for (let i = 0; i < 21; i += 1) {
      const { voorstel } = await stelVoor();
      await beheer.trekVoorstelIn(BRAM, voorstel?.nummer ?? 0);
    }
    await stelVoor();
    const { open, eerder, meer } = await goedkeuren.bekijken(GIJS);
    expect(open.map((v) => (v.soort === 'beleid' ? v.soort : v.controle))).toEqual(['toets', 'andere-vaststeller']);
    expect([eerder.length, eerder[0]?.nummer, meer]).toEqual([20, 22, true]);
  });

  it('duurt de lock te lang, dan verandert er niets en staat dat in de audit (LES-0015)', async () => {
    await stelVoor();
    opslag.bezet = true;
    await expect(goedkeuren.keurGoed(GIJS, 1)).rejects.toBeInstanceOf(MeldingBezet);
    expect(opslag.audit.at(-1)?.regel.handeling).toBe('goedkeuren bezet');
    expect(opslag.stand(vlietdorp).voorstellen[0]?.voorstel.afhandeling).toBeNull();
  });

  it('alleen de vaste velden (BE-I1)', async () => {
    await stelVoor();
    const { voorstel } = await overzicht();
    expect(Object.keys(voorstel ?? {})).toEqual(VOORSTELVELDEN.voorstel);
    const [open] = (await goedkeuren.bekijken(GIJS)).open;
    expect(Object.keys(open ?? {})).toEqual([...VOORSTELVELDEN.voorstel, ...BEOORDEELVELDEN]);
    expect(Object.keys(open?.gevolgen ?? {})).toEqual(VOORSTELVELDEN.gevolgen);
  });
});
