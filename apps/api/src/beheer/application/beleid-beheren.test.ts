import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { beleidsrijen, type Beleidswens } from '../../inkomen/domain/beleid.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { BeheerGeweigerd, GeenBeheerder, NietGevonden } from './beheerhandeling.js';
import { BELEID_VELDEN, BeleidBeheren } from './beleid-beheren.js';
import { ControlesBeheren } from './controles-beheren.js';
import { GeheugenBeheeropslag } from './geheugen-beheeropslag.testhulp.js';
import type { Beheerder } from './poorten.js';
import { VOORSTELVELDEN } from './voorstelbeeld.js';
import { VoorstellenGoedkeuren } from './voorstellen-goedkeuren.js';

// R-080: een beheerder stelt nieuw beleid voor bijzondere bijstand voor, een goedkeurder beslist (ADR-0052, aanvulling 2026-12-29, deel 5), met een
// opslag in het geheugen. Synthetisch.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const BRAM: Beheerder = { id: 'u-bram', gemeente: vlietdorp, rollen: ['beheerder'] };
const GIJS: Beheerder = { ...BRAM, id: 'u-gijs', rollen: ['goedkeurder'] };
const WAAROM = 'Synthetisch: het college stelde nieuw beleid vast.';
const dag = kalenderdatum;
const GELDEND: Beleidswens = {
  vrijgesteldPercentage: 12_000,
  draagkrachtpercentage: 5000,
  draagkrachtperiode: 12,
  drempelbedragToepassen: false,
  eigenDrempelbedrag: null,
  aanvraagtermijn: 3,
  bron: 'Beleidsregels Vlietdorp 2027 (synthetisch)',
  ingangsdag: dag('2027-01-01'),
  laatsteDag: dag('2027-12-31'),
};
const NIEUW: Beleidswens = { ...GELDEND, draagkrachtpercentage: 4000, ingangsdag: dag('2027-03-01') };

let opslag: GeheugenBeheeropslag;
let beheer: BeleidBeheren;
let goedkeuren: VoorstellenGoedkeuren;

const opDag = (d: string) => {
  opslag.nu = () => new Date(`${d}T09:00:00Z`);
};
beforeEach(() => {
  opslag = new GeheugenBeheeropslag();
  opDag('2027-02-15');
  const nu = () => opslag.nu().toISOString();
  beheer = new BeleidBeheren(opslag, nu);
  goedkeuren = new VoorstellenGoedkeuren(opslag, nu);
  const s = opslag.stand(vlietdorp);
  s.ontvangend = { ...s.ontvangend, inkomen: 'inkomen' };
  s.medewerkers.push({ id: 'u-bram', naam: 'Bram Synthetisch' }, { id: 'u-gijs', naam: 'Gijs Synthetisch' });
  s.parameters.push(
    ...beleidsrijen(GELDEND).map((r, i) => ({ ...r, id: String(i + 1), geregistreerdOp: new Date('2026-12-20') })),
  );
});

const stelVoor = (beleid = NIEUW, versie = 6) => beheer.stelVoor(BRAM, { beleid, versie, waarom: WAAROM });
const geweigerd = async (werk: Promise<unknown>) =>
  werk.then(
    () => 'gelukt',
    (fout: unknown) => (fout instanceof BeheerGeweigerd ? fout.reden : String(fout)),
  );
const handelingen = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);

describe('het beleid bekijken en een voorstel doen (R-080)', () => {
  it('wat er geldt, per periode, en na goedkeuren het nieuwe beleid ernaast', async () => {
    const { beleid } = await beheer.bekijken(BRAM);
    expect(beleid?.perioden.map((p) => [p.vanaf, p.totEnMet])).toEqual([['2027-02-01', '2027-12-31']]);
    expect([beleid?.versie, beleid?.voorstel, beleid?.meer]).toEqual([6, null, false]);

    expect((await stelVoor()).perioden).toEqual(beleid?.perioden);
    await goedkeuren.keurGoed(GIJS, 1);
    const na = (await beheer.bekijken(BRAM)).beleid;
    expect(na?.perioden.map((p) => [p.vanaf, p.beleid?.draagkrachtpercentage])).toEqual([
      ['2027-02-01', 5000],
      ['2027-03-01', 4000],
    ]);
    expect(na?.voorstel?.status).toBe('goedgekeurd');
    expect(na?.wijzigingen).toMatchObject([
      {
        door: { naam: 'Gijs Synthetisch' },
        ingangsdag: '2027-03-01',
        voorstel: { door: { naam: 'Bram Synthetisch' } },
      },
    ]);
  });

  it('een gemeente zonder Inkomen heeft geen beleid, en stelt niets voor', async () => {
    const s = opslag.stand(vlietdorp);
    s.ontvangend = { ...s.ontvangend, inkomen: null };
    expect(await beheer.bekijken(BRAM)).toEqual({ beleid: null });
    expect(await geweigerd(stelVoor())).toBe('domein staat uit');
    expect(await geweigerd(beheer.gevolgen(BRAM, NIEUW))).toBe('domein staat uit');
  });

  it('de gevolgen vooraf: oud naast nieuw, en wat er daarna geldt; er verandert niets', async () => {
    const { nu, daarna } = await beheer.gevolgen(BRAM, { ...NIEUW, laatsteDag: dag('2027-08-31') });
    expect([nu?.draagkrachtpercentage, daarna.vanaf, daarna.beleid?.draagkrachtpercentage]).toEqual([
      5000,
      '2027-09-01',
      5000,
    ]);
    expect(opslag.stand(vlietdorp).voorstellen).toEqual([]);
    expect(await geweigerd(beheer.gevolgen(BRAM, GELDEND))).toBe('dag in het verleden');
  });

  it('één open voorstel tegelijk; intrekken geeft weer ruimte, maar niet via een controle', async () => {
    await stelVoor();
    expect(await geweigerd(stelVoor())).toBe('al een voorstel');
    const controles = new ControlesBeheren(opslag, () => opslag.nu().toISOString());
    await expect(controles.trekVoorstelIn(BRAM, 1)).rejects.toBeInstanceOf(NietGevonden);
    expect((await beheer.trekVoorstelIn({ ...BRAM, id: 'u-lotte' }, 1)).voorstel?.status).toBe('ingetrokken');
    expect(await geweigerd(stelVoor())).toBe('gelukt');
    await expect(beheer.trekVoorstelIn(BRAM, 99)).rejects.toBeInstanceOf(NietGevonden);
  });

  it('een voorstel over een controle trek je hier niet in', async () => {
    const controles = new ControlesBeheren(opslag, () => opslag.nu().toISOString());
    const wens = { controle: 'toets', soort: 'uitzetten', ingangsdag: dag('2027-03-01') } as const;
    await controles.stelVoor(BRAM, { ...wens, versie: 0, waarom: WAAROM });
    await expect(beheer.trekVoorstelIn(BRAM, 1)).rejects.toBeInstanceOf(NietGevonden);
  });

  it('wat een collega intussen vastlegde, overschrijft niemand ongemerkt', async () => {
    expect(await geweigerd(stelVoor(NIEUW, 5))).toBe('intussen gewijzigd');
  });

  it('elke stap staat in de audit, ook een weigering', async () => {
    await beheer.bekijken(BRAM);
    await geweigerd(stelVoor(GELDEND));
    expect(handelingen()).toEqual([
      ['u-bram', 'raadplegen', 'parameter', 'beleid', 'inrichting beheren'],
      ['u-bram', 'geschiedenis raadplegen', 'parameter', 'beleid', 'inrichting beheren'],
      ['u-bram', 'voorstellen geweigerd', 'parameter', 'beleid', 'inrichting beheren'],
    ]);
    opslag.bezet = true;
    await expect(stelVoor()).rejects.toBeInstanceOf(MeldingBezet);
    expect(opslag.audit.at(-1)?.regel.handeling).toBe('voorstellen bezet');
  });

  it('alleen een beheerder: een goedkeurder komt er niet in, en er komt geen auditregel', async () => {
    await expect(beheer.bekijken(GIJS)).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.gevolgen(GIJS, NIEUW)).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.trekVoorstelIn(GIJS, 1)).rejects.toBeInstanceOf(GeenBeheerder);
    expect(opslag.audit).toEqual([]);
  });

  it('alleen de vaste velden (BE-I1)', async () => {
    await stelVoor();
    const { beleid } = await beheer.bekijken(BRAM);
    expect(Object.keys(beleid ?? {}).sort()).toEqual([...BELEID_VELDEN.overzicht].sort());
    expect(Object.keys(beleid?.perioden[0] ?? {})).toEqual(BELEID_VELDEN.periode);
    expect(Object.keys(beleid?.voorstel ?? {})).toEqual(VOORSTELVELDEN.beleidsvoorstel);
    expect(Object.keys(beleid?.voorstel?.beleid ?? {}).sort()).toEqual([...VOORSTELVELDEN.beleid].sort());
    expect(Object.keys(await beheer.gevolgen(BRAM, NIEUW))).toEqual(BELEID_VELDEN.gevolgen);
    await goedkeuren.keurGoed(GIJS, 1);
    const [wijziging] = (await beheer.bekijken(BRAM)).beleid?.wijzigingen ?? [];
    expect(Object.keys(wijziging ?? {})).toEqual(BELEID_VELDEN.wijziging);
  });
});

describe('het beleid goedkeuren (R-080)', () => {
  it('de goedkeurder ziet het hele voorstel met wat er nu geldt, naast een voorstel over een controle', async () => {
    await stelVoor();
    const { open } = await goedkeuren.bekijken(GIJS);
    expect(open).toMatchObject([
      {
        soort: 'beleid',
        ingangsdag: '2027-03-01',
        beleid: { draagkrachtpercentage: 4000 },
        gevolgen: { nu: { draagkrachtpercentage: 5000 }, daarna: { vanaf: '2028-01-01', beleid: null } },
        eigen: false,
      },
    ]);
    expect(await geweigerd(goedkeuren.keurGoed({ ...GIJS, id: 'u-bram' }, 1))).toBe('eigen voorstel');
    expect((await goedkeuren.wijsAf(GIJS, 1, 'Synthetisch: nog niet vastgesteld.')).status).toBe('afgewezen');
    expect((await goedkeuren.bekijken(GIJS)).eerder.map((v) => v.soort)).toEqual(['beleid']);
  });

  it('is het beleid intussen gewijzigd of de dag voorbij, dan gaat het niet door', async () => {
    await stelVoor();
    opDag('2027-03-02');
    expect(await geweigerd(goedkeuren.keurGoed(GIJS, 1))).toBe('voorstel verlopen');
    opDag('2027-02-15');
    const s = opslag.stand(vlietdorp);
    s.parameters.push(...s.parameters.slice(0, 1).map((r) => ({ ...r, id: '7', geregistreerdOp: new Date() })));
    expect(await geweigerd(goedkeuren.keurGoed(GIJS, 1))).toBe('intussen gewijzigd');
  });

  it('komt er na het voorstel een lager landelijk drempelbedrag, dan gaat een hoger eigen bedrag niet door; afwijzen kan wel', async () => {
    const landelijk = (id: string, waarde: number) =>
      opslag.stand(vlietdorp).parameters.push({
        id,
        naam: 'drempelbedrag',
        waarde,
        vervalt: false,
        geldtVan: dag('2027-01-01'),
        geldtTotEnMet: dag('2027-12-31'),
        bron: 'B-076',
        geregistreerdOp: opslag.nu(),
      });
    landelijk('7', 18_100);
    expect(await geweigerd(stelVoor({ ...NIEUW, drempelbedragToepassen: true, eigenDrempelbedrag: 18_000 }))).toBe(
      'gelukt',
    );
    opDag('2027-02-16');
    landelijk('8', 17_000);
    expect(await geweigerd(goedkeuren.keurGoed(GIJS, 1))).toBe('eigen drempelbedrag te hoog');
    expect(opslag.audit.at(-1)?.regel.handeling).toBe('goedkeuren geweigerd');
    expect((await goedkeuren.wijsAf(GIJS, 1, 'Synthetisch: het bedrag is te hoog.')).status).toBe('afgewezen');
  });
});
