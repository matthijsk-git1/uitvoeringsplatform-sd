import { beforeEach, describe, expect, it } from 'vitest';
import type { Productrij } from '../../berichtenverkeer/domain/aanbod.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Aanbodwijziging, Productvan } from '../domain/aanbod-wijzigen.js';
import { AANBOD_VELDEN, AanbodBeheren } from './aanbod-beheren.js';
import { BeheerGeweigerd, GeenBeheerder, NietGevonden } from './beheerhandeling.js';
import { GeheugenBeheeropslag, LEGE_WIJZIGING } from './geheugen-beheeropslag.testhulp.js';
import type { Beheerder } from './poorten.js';

// R-075: de beheerder beheert welke aanbieder welke hulp levert (ADR-0052, tweede aanvulling), met een opslag in het geheugen. Synthetisch.
const namen = ['vlietdorp', 'heuvelstad'];
const vlietdorp = parseGemeente('vlietdorp', namen);
const heuvelstad = parseGemeente('heuvelstad', namen);
const BRAM: Beheerder = { id: 'u-bram', gemeente: vlietdorp, rollen: ['beheerder'] };
const dag = kalenderdatum;
const VANDAAG = dag('2027-02-15');
const BEGELEIDING: Productvan = { domein: 'wmo', voorziening: 'begeleiding' };
const JEUGD: Productvan = { domein: 'jeugd', aanbieder: 'aanbieder-vlietdorp' };
const VB01 = { aanbieder: 'aanbieder-vlietdorp', categorie: '02', code: 'VB01' };
const VJ45 = { aanbieder: 'aanbieder-vlietdorp', categorie: '45', code: 'VJ45' };

let opslag: GeheugenBeheeropslag;
let beheer: AanbodBeheren;

const VANAF_HET_BEGIN: Pick<Productrij, 'geldtVan' | 'laatsteDag' | 'ingetrokken'> = {
  geldtVan: null,
  laatsteDag: null,
  ingetrokken: false,
};

beforeEach(() => {
  opslag = new GeheugenBeheeropslag();
  opslag.nu = () => new Date('2027-02-15T09:00:00Z');
  let teller = 0;
  beheer = new AanbodBeheren(
    opslag,
    () => opslag.nu().toISOString(),
    () => String((teller += 1)),
  );
  const s = opslag.stand(vlietdorp);
  s.medewerkers.push({ id: 'u-bram', naam: 'Bram Synthetisch' });
  s.aanbod = {
    aanbieders: [
      { id: 'aanbieder-vlietdorp', naam: 'Aanbieder Vlietdorp (synthetisch)', agbCode: '00000001', laatsteDag: null },
    ],
    voorzieningen: [{ id: 'begeleiding', naam: 'begeleiding', aanvragen: 9, zonderBesluit: 5 }],
    producten: [
      { van: BEGELEIDING, volgnummer: 1, ...VB01, ...VANAF_HET_BEGIN },
      { van: JEUGD, volgnummer: 2, ...VJ45, ...VANAF_HET_BEGIN },
    ],
    jeugd: true,
  };
  s.aanbodgeschiedenis = [{ ...LEGE_WIJZIGING, voorziening: 'begeleiding', ...VB01 }];
  s.aangebodenProducten = [
    { van: BEGELEIDING, aanbod: VB01, ingangsdatum: dag('2027-03-15'), aantal: 2 },
    { van: BEGELEIDING, aanbod: VB01, ingangsdatum: dag('2027-02-22'), aantal: 1 },
  ];
});

const wijzig = (wijziging: Aanbodwijziging) => beheer.wijzig(BRAM, wijziging);
const weigering = async (werk: Promise<unknown>) =>
  werk.then(
    () => 'gelukt',
    (fout: unknown) => (fout instanceof BeheerGeweigerd ? fout.reden : String(fout)),
  );
const begeleiding = async () => {
  const { voorzieningen } = await beheer.bekijken(BRAM);
  const gevonden = voorzieningen.find((v) => v.id === 'begeleiding');
  if (gevonden === undefined) throw new Error('geen begeleiding');
  return gevonden;
};
const product = (anders: Partial<Extract<Aanbodwijziging, { soort: 'product wijzigen' }>> = {}): Aanbodwijziging => ({
  soort: 'product wijzigen',
  voorziening: 'begeleiding',
  ...VB01,
  code: 'VB02',
  ingangsdag: VANDAAG,
  ...anders,
});

describe('het aanbod beheren (R-075)', () => {
  it('GC-264: aanbieder, product met ingangsdag, intrekken, laatste dag en voorziening, met de geschiedenis erbij', async () => {
    // 1.
    const nieuw = { soort: 'aanbieder toevoegen', naam: 'Aanbieder Noord (synthetisch)', agbCode: '00000077' } as const;
    const { id: noord } = await wijzig(nieuw);
    expect((await beheer.bekijken(BRAM)).aanbieders.map((a) => a.naam)).toContain('Aanbieder Noord (synthetisch)');
    expect(await weigering(wijzig({ ...nieuw, naam: 'Een andere naam' }))).toBe('agb-code bestaat al');
    // 2.
    const maart = product({ aanbieder: noord, code: 'NB01', ingangsdag: dag('2027-03-01') });
    const vooraf = await beheer.gevolgen(BRAM, maart);
    expect([String(vooraf.vervallen), String(vooraf.zonderBesluit)]).toEqual(['2', '5']);
    expect((await begeleiding()).gepland).toEqual([]);
    // 3.
    await wijzig(maart);
    const gepland = { ingangsdag: '2027-03-01', aanbieder: noord, categorie: '02', code: 'NB01', laatsteDag: null };
    expect(await begeleiding()).toMatchObject({ nu: { ...VB01, code: 'VB01' }, gepland: [gepland] });
    // 4.
    await wijzig({ soort: 'geplande wijziging intrekken', van: BEGELEIDING, ingangsdag: dag('2027-03-01') });
    expect((await begeleiding()).gepland).toEqual([]);
    // 5.
    await wijzig({ soort: 'laatste dag product', van: BEGELEIDING, laatsteDag: dag('2027-03-31') });
    expect((await begeleiding()).nu).toEqual({ ...VB01, laatsteDag: '2027-03-31' });
    // 6.
    const dagbesteding = await wijzig({
      soort: 'voorziening toevoegen',
      naam: 'dagbesteding',
      aanbieder: noord,
      categorie: '07',
      code: 'NG07',
      ingangsdag: dag('2027-04-01'),
    });
    const { voorzieningen } = await beheer.bekijken(BRAM);
    expect(voorzieningen.find((v) => v.naam === 'dagbesteding')).toMatchObject({
      aangevraagd: false,
      nu: null,
      gepland: [{ ingangsdag: '2027-04-01', aanbieder: noord, code: 'NG07' }],
    });
    // 7.
    const hernoem = (voorziening: string, naam: string) =>
      weigering(wijzig({ soort: 'voorziening hernoemen', voorziening, naam }));
    expect(await hernoem('begeleiding', 'begeleiding thuis')).toBe('voorziening al aangevraagd');
    expect(await hernoem(dagbesteding.id, 'dagbesteding in een groep')).toBe('gelukt');
    // 8.
    expect(await weigering(wijzig(product({ ingangsdag: dag('2027-02-14') })))).toBe('dag in het verleden');
    await wijzig(product());
    expect(await weigering(wijzig(product()))).toBe('niets veranderd');
    // 9.
    const { wijzigingen, meer } = await beheer.bekijken(BRAM);
    expect(wijzigingen.map((w) => [w.soort, w.onderdeel, w.door?.naam ?? null])).toEqual([
      ['toegevoegd', 'product', 'Bram Synthetisch'],
      ['gewijzigd', 'voorziening', 'Bram Synthetisch'],
      ['toegevoegd', 'product', 'Bram Synthetisch'],
      ['toegevoegd', 'voorziening', 'Bram Synthetisch'],
      ['toegevoegd', 'product', 'Bram Synthetisch'],
      ['ingetrokken', 'product', 'Bram Synthetisch'],
      ['toegevoegd', 'product', 'Bram Synthetisch'],
      ['toegevoegd', 'aanbieder', 'Bram Synthetisch'],
      ['beginstand', 'product', null],
    ]);
    expect([wijzigingen.at(-1)?.tijdstip, meer]).toEqual([null, false]);
  });

  it.each([['consulent'], ['teamleider'], ['inwoner']])('een %s: niets gelezen en geen auditregel', async (rol) => {
    const ander = { ...BRAM, rollen: [rol] };
    await expect(beheer.bekijken(ander)).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.wijzig(ander, product())).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.gevolgen(ander, product())).rejects.toBeInstanceOf(GeenBeheerder);
    expect([opslag.actoren, opslag.audit]).toEqual([[], []]);
  });

  it('kijken geeft twee auditregels, vooruitkijken en een weigering één; de wijziging zelf legt de database vast', async () => {
    await beheer.bekijken(BRAM);
    await beheer.gevolgen(BRAM, product());
    await weigering(wijzig(product({ code: 'TELANG' })));
    await expect(wijzig(product({ voorziening: 'onbekend' }))).rejects.toBeInstanceOf(NietGevonden);
    await wijzig(product());
    expect(opslag.audit.map(({ regel }) => [regel.handeling, regel.objecttype, regel.objectId, regel.doel])).toEqual([
      ['raadplegen', 'aanbod', 'aanbod', 'inrichting beheren'],
      ['geschiedenis raadplegen', 'aanbod', 'aanbod', 'inrichting beheren'],
      ['raadplegen', 'aanbod', 'begeleiding', 'inrichting beheren'],
      ['product wijzigen geweigerd', 'aanbod', 'begeleiding', 'inrichting beheren'],
      ['product wijzigen geweigerd', 'aanbod', 'onbekend', 'inrichting beheren'],
    ]);
  });

  it('vooruitkijken weigert wat niet kan, en legt niets vast', async () => {
    expect(await weigering(beheer.gevolgen(BRAM, product({ ingangsdag: dag('2027-02-14') })))).toBe(
      'dag in het verleden',
    );
    await beheer.gevolgen(BRAM, product());
    expect(opslag.stand(vlietdorp).aanbod.producten).toHaveLength(2);
  });

  it('duurt de lock te lang, dan verandert er niets en staat dat in de audit (LES-0015)', async () => {
    opslag.bezet = true;
    await expect(wijzig(product())).rejects.toBeInstanceOf(MeldingBezet);
    expect(opslag.audit.map(({ regel }) => regel.handeling)).toEqual(['product wijzigen bezet']);
    expect(opslag.stand(vlietdorp).aanbod.producten).toHaveLength(2);
  });

  it('een andere gemeente blijft zoals ze was, en zonder Jeugd staan er geen producten van Jeugd', async () => {
    await wijzig(product());
    const buren = await beheer.bekijken({ ...BRAM, gemeente: heuvelstad });
    expect([buren.aanbieders, buren.voorzieningen, buren.jeugdproducten, buren.wijzigingen]).toEqual([
      [],
      [],
      null,
      [],
    ]);
  });

  it('Jeugd: een ander product voor dezelfde aanbieder, altijd met categorie 45', async () => {
    await wijzig({
      soort: 'jeugdproduct wijzigen',
      aanbieder: 'aanbieder-vlietdorp',
      code: 'VJ46',
      ingangsdag: dag('2027-03-01'),
    });
    expect((await beheer.bekijken(BRAM)).jeugdproducten).toEqual([
      {
        aanbieder: 'aanbieder-vlietdorp',
        nu: { ...VJ45, laatsteDag: null },
        gepland: [{ ingangsdag: '2027-03-01', ...VJ45, code: 'VJ46', laatsteDag: null }],
      },
    ]);
  });

  it('hoogstens twintig wijzigingen, met de vermelding dat er meer zijn', async () => {
    for (let i = 0; i < 20; i += 1) await wijzig(product({ code: i % 2 === 0 ? 'VB02' : 'VB03' }));
    const { wijzigingen, meer } = await beheer.bekijken(BRAM);
    expect([wijzigingen.length, meer]).toEqual([20, true]);
  });

  it('alleen de vaste velden: geen aantallen aanvragen en geen zaken (BE-I1)', async () => {
    const overzicht = await beheer.bekijken(BRAM);
    const velden = (waarde: object | undefined) => Object.keys(waarde ?? {}).sort();
    expect(velden(overzicht)).toEqual([...AANBOD_VELDEN.overzicht].sort());
    expect(velden(overzicht.aanbieders[0])).toEqual([...AANBOD_VELDEN.aanbieder].sort());
    expect(velden(overzicht.voorzieningen[0])).toEqual([...AANBOD_VELDEN.voorziening].sort());
    expect(velden(overzicht.jeugdproducten?.[0])).toEqual([...AANBOD_VELDEN.jeugdproduct].sort());
    expect(velden(await beheer.gevolgen(BRAM, product()))).toEqual([...AANBOD_VELDEN.gevolgen].sort());
  });
});
