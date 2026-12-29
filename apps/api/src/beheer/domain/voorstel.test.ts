import { describe, expect, it } from 'vitest';
import { type Controle, type Controlerij, laatsteNummer, metVastlegging } from '../../controle/domain/controle.js';
import { beleidOp, beleidsrijen, type Beleidswens } from '../../inkomen/domain/beleid.js';
import type { Parameterrij } from '../../inkomen/domain/parameters.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  hoeIntrekken,
  magAfwijzen,
  magBeleidVoorstellen,
  magGoedkeuren,
  magIntrekken,
  magVoorstellen,
  type Controlevoorstel,
  onderwerpVan,
  type Voorstel,
  voorstelgevolgen,
  voorstelstatus,
  type Voorstelwens,
} from './voorstel.js';

// R-079 Een tweede persoon keurt goed dat een controle uitgaat. Synthetisch.
const dag = (waarde: string): Kalenderdatum => kalenderdatum(waarde);
const VANDAAG = dag('2027-02-15');
const WAAROM = 'Synthetisch: de proef is afgelopen.';
const rij = (volgnummer: number, d: string, aan: boolean | null, controle: Controle = 'toets'): Controlerij => ({
  volgnummer,
  controle,
  geldtVan: dag(d),
  aan,
});
const uitzetten = (d: string, controle: Controle = 'toets'): Voorstelwens => ({
  controle,
  soort: 'uitzetten',
  ingangsdag: dag(d),
});
const intrekken = (d: string): Voorstelwens => ({ controle: 'toets', soort: 'intrekken', ingangsdag: dag(d) });
/** Uit in maart, en vanaf april weer aan. */
const GEPLAND = [rij(1, '2027-03-01', false), rij(2, '2027-04-01', true)];
const voorstel = (wens: Voorstelwens, anders: Partial<Controlevoorstel> = {}): Controlevoorstel => ({
  nummer: 1,
  ...wens,
  waarom: WAAROM,
  versie: 0,
  door: 'u-bram',
  afhandeling: null,
  ...anders,
});

describe('een voorstel doen (R-079)', () => {
  it.each([
    ['uitzetten op een dag waarop ze aan staat', uitzetten('2027-05-01'), null],
    ['uitzetten vandaag', uitzetten('2027-02-15'), null],
    ['uitzetten gisteren', uitzetten('2027-02-14'), 'dag in het verleden'],
    ['uitzetten terwijl ze dan al uit staat', uitzetten('2027-03-15'), 'niets veranderd'],
    ['een geplande "aan" intrekken', intrekken('2027-04-01'), null],
    ['een geplande "uit" intrekken', intrekken('2027-03-01'), 'geen goedkeuring nodig'],
    ['iets intrekken dat niet gepland staat', intrekken('2027-03-02'), 'geen geplande wijziging'],
  ] as const)('%s', (_wat, wens, fout) => {
    expect(magVoorstellen(GEPLAND, null, wens, WAAROM, 2, VANDAAG)).toBe(fout);
  });

  it('niet zonder reden, niet met een te lange, en niet als de controle intussen is gewijzigd', () => {
    const wens = uitzetten('2027-05-01');
    for (const waarom of ['', '   ', 'x'.repeat(1001)]) {
      expect(magVoorstellen(GEPLAND, null, wens, waarom, 2, VANDAAG)).toBe('reden ongeldig');
    }
    expect(magVoorstellen(GEPLAND, null, wens, 'x'.repeat(1000), 2, VANDAAG)).toBeNull();
    expect(magVoorstellen(GEPLAND, null, wens, WAAROM, 1, VANDAAG)).toBe('intussen gewijzigd');
  });

  it('een voorstel dat afgehandeld of vervallen is, houdt een nieuw voorstel niet tegen', () => {
    const vorige = voorstel(uitzetten('2027-05-01'), { versie: 2 });
    const mag = (v: Voorstel) => magVoorstellen(GEPLAND, v, uitzetten('2027-05-02'), WAAROM, 2, VANDAAG);
    expect(mag(vorige)).toBe('al een voorstel');
    expect(mag({ ...vorige, ingangsdag: dag('2027-02-14') })).toBeNull();
    expect(mag({ ...vorige, versie: 1 })).toBeNull();
    for (const uitkomst of ['goedgekeurd', 'afgewezen', 'ingetrokken'] as const) {
      expect(mag({ ...vorige, afhandeling: uitkomst })).toBeNull();
    }
  });
});

describe('een voorstel beoordelen (R-079)', () => {
  it('GC-280: na de ingangsdag, na een andere wijziging en na het intrekken kan goedkeuren niet meer', () => {
    const v = voorstel(uitzetten('2027-03-01', 'andere-vaststeller'));
    const mag = (vandaag: string, rijen: readonly Controlerij[] = [], van = v) =>
      magGoedkeuren(van, laatsteNummer(rijen, van.controle), 'u-gijs', dag(vandaag));
    const tweede = (controle: Controle) =>
      magVoorstellen([], v.controle === controle ? v : null, uitzetten('2027-03-01', controle), WAAROM, 0, VANDAAG);
    expect(tweede('andere-vaststeller')).toBe('al een voorstel');
    expect(tweede('toets')).toBeNull();

    expect(mag('2027-02-15')).toBeNull();
    expect(mag('2027-03-01')).toBeNull();
    expect(mag('2027-03-02')).toBe('voorstel verlopen');

    const doorDeLeverancier = [rij(1, '2027-02-15', false, 'andere-vaststeller')];
    expect(mag('2027-02-15', doorDeLeverancier)).toBe('intussen gewijzigd');
    expect(mag('2027-02-15', [rij(1, '2027-02-15', false, 'toets')])).toBeNull();

    expect(mag('2027-02-15', [], { ...v, afhandeling: 'ingetrokken' })).toBe('al afgehandeld');
  });

  it('wie het voorstel deed, keurt niet goed en wijst niet af', () => {
    const v = voorstel(uitzetten('2027-03-01'));
    expect(magGoedkeuren(v, 0, 'u-bram', VANDAAG)).toBe('eigen voorstel');
    expect(magAfwijzen(v, 0, 'u-bram', 'Synthetisch', VANDAAG)).toBe('eigen voorstel');
    expect(magAfwijzen(v, 0, 'u-gijs', 'Synthetisch', VANDAAG)).toBeNull();
    expect(magAfwijzen(v, 0, 'u-gijs', '  ', VANDAAG)).toBe('reden ongeldig');
  });

  it('een voorstel om een dag in te trekken verloopt op die dag zelf: dan is ze al ingegaan', () => {
    const v = voorstel(intrekken('2027-04-01'), { versie: 2 });
    expect(magGoedkeuren(v, 2, 'u-gijs', dag('2027-03-31'))).toBeNull();
    expect(magGoedkeuren(v, 2, 'u-gijs', dag('2027-04-01'))).toBe('voorstel verlopen');
  });

  it('een beheerder trekt alleen een open voorstel in', () => {
    const v = voorstel(uitzetten('2027-03-01'));
    expect(magIntrekken(v, 0, VANDAAG)).toBeNull();
    expect(magIntrekken({ ...v, afhandeling: 'goedgekeurd' }, 0, VANDAAG)).toBe('al afgehandeld');
    expect(magIntrekken(v, 0, dag('2027-03-02'))).toBe('voorstel verlopen');
  });

  it('de stand van een voorstel: de afhandeling telt eerst', () => {
    const v = voorstel(uitzetten('2027-03-01'));
    expect(voorstelstatus(v, 0, VANDAAG)).toBe('open');
    expect(voorstelstatus(v, 0, dag('2027-03-02'))).toBe('verlopen');
    expect(voorstelstatus(v, 4, VANDAAG)).toBe('achterhaald');
    expect(voorstelstatus({ ...v, afhandeling: 'goedgekeurd' }, 4, VANDAAG)).toBe('goedgekeurd');
  });
});

describe('hoe een geplande stand weggaat (R-079)', () => {
  it('een "uit" direct, een "aan" met een voorstel, en niet als er niets door verandert', () => {
    expect(hoeIntrekken(GEPLAND, 'toets', dag('2027-03-01'), VANDAAG)).toBe('direct');
    expect(hoeIntrekken(GEPLAND, 'toets', dag('2027-04-01'), VANDAAG)).toBe('voorstel');
    expect(hoeIntrekken(GEPLAND, 'toets', dag('2027-04-02'), VANDAAG)).toBeNull();
    const zonderUit = metVastlegging(GEPLAND, { controle: 'toets', geldtVan: dag('2027-03-01'), aan: null });
    expect(hoeIntrekken(zonderUit, 'toets', dag('2027-04-01'), VANDAAG)).toBeNull();
  });
});

describe('de gevolgen vooraf (R-079)', () => {
  const aangeboden = [
    { metToets: true, aantal: 2 },
    { metToets: false, aantal: 5 },
  ];
  const gevolgen = (wens: Voorstelwens, rijen: readonly Controlerij[] = []) =>
    voorstelgevolgen(rijen, wens, aangeboden);

  it('de toets uitzetten laat vervallen wat met toets is aangeboden; de andere controles niets', () => {
    expect(gevolgen(uitzetten('2027-03-01'))).toEqual({ vervalt: 2, eenPersoon: false, weerAan: null });
    expect(gevolgen(uitzetten('2027-03-01', 'andere-vaststeller')).vervalt).toBe(0);
    expect(gevolgen(uitzetten('2027-03-01', 'alleen-voor-jezelf'))).toEqual({
      vervalt: 0,
      eenPersoon: false,
      weerAan: null,
    });
    expect(gevolgen(intrekken('2027-04-01'), GEPLAND)).toEqual({ vervalt: 0, eenPersoon: false, weerAan: null });
  });

  it('staat er later een "aan" gepland, dan zegt het tot wanneer ze uit staat', () => {
    expect(gevolgen(uitzetten('2027-02-20'), GEPLAND).weerAan).toBe('2027-04-01');
  });

  it('één persoon beslist alleen als de toets en de andere vaststeller op dezelfde dag uit staan', () => {
    const anderUit = [rij(1, '2027-03-10', false, 'andere-vaststeller')];
    expect(gevolgen(uitzetten('2027-03-01'), anderUit).eenPersoon).toBe(true);
    const weerAan = [...anderUit, rij(2, '2027-03-05', true, 'toets')];
    expect(gevolgen(uitzetten('2027-03-01'), weerAan)).toEqual({
      vervalt: 2,
      eenPersoon: false,
      weerAan: '2027-03-05',
    });
    const toetsUit = [rij(1, '2027-01-01', false, 'toets')];
    expect(gevolgen(uitzetten('2027-03-01', 'andere-vaststeller'), toetsUit).eenPersoon).toBe(true);
    expect(gevolgen(uitzetten('2027-03-01', 'alleen-voor-jezelf'), [...toetsUit, ...anderUit]).eenPersoon).toBe(false);
  });
});

describe('het beleid voor bijzondere bijstand voorstellen (R-080)', () => {
  const BELEID: Beleidswens = {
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
  const rijenVan = (wens: Beleidswens, vanaf: number): Parameterrij[] =>
    beleidsrijen(wens).map((r, i) => ({
      ...r,
      id: String(vanaf + i),
      geregistreerdOp: new Date(Date.UTC(2027, 0, 1, 0, vanaf, i)),
    }));
  const STAAND = rijenVan(BELEID, 1);
  const NIEUW = { ...BELEID, draagkrachtpercentage: 4000, ingangsdag: dag('2027-03-01') };
  const doorBram: Voorstel = {
    nummer: 1,
    soort: 'beleid',
    ingangsdag: NIEUW.ingangsdag,
    beleid: NIEUW,
    waarom: WAAROM,
    versie: 6,
    door: 'u-bram',
    afhandeling: null,
  };
  const percentage = (rijen: readonly Parameterrij[], op: string) => beleidOp(rijen, dag(op))?.draagkrachtpercentage;

  it('GC-282: een ander keurt het goed, en pas dan verandert het voor aanvragen vanaf die maand', () => {
    const mag = (laatste: Voorstel | null, versie = 6) =>
      magBeleidVoorstellen(STAAND, laatste, NIEUW, WAAROM, versie, VANDAAG);
    expect(NIEUW.laatsteDag).toBe('2027-12-31');
    expect(mag(null)).toBeNull();
    expect(mag(doorBram)).toBe('al een voorstel');
    expect(magVoorstellen([], null, uitzetten('2027-03-01'), WAAROM, 0, VANDAAG)).toBeNull();

    expect(magGoedkeuren(doorBram, 6, 'u-bram', VANDAAG)).toBe('eigen voorstel');
    expect(magGoedkeuren(doorBram, 6, 'u-gijs', VANDAAG)).toBeNull();
    const goedgekeurd = [...STAAND, ...rijenVan(NIEUW, 7)];
    expect([percentage(goedgekeurd, '2027-02-28'), percentage(goedgekeurd, '2027-03-01')]).toEqual([5000, 4000]);

    expect(magGoedkeuren(doorBram, 6, 'u-gijs', dag('2027-03-01'))).toBeNull();
    expect(magGoedkeuren(doorBram, 6, 'u-gijs', dag('2027-03-02'))).toBe('voorstel verlopen');
    expect(magGoedkeuren(doorBram, 12, 'u-gijs', VANDAAG)).toBe('intussen gewijzigd');
    expect(mag(null, 5)).toBe('intussen gewijzigd');
  });

  it('niet zonder reden, en wat niet kan volgens het beleid zelf, kan hier ook niet', () => {
    expect(magBeleidVoorstellen(STAAND, null, NIEUW, ' ', 6, VANDAAG)).toBe('reden ongeldig');
    expect(magBeleidVoorstellen(STAAND, null, BELEID, WAAROM, 6, VANDAAG)).toBe('dag in het verleden');
  });

  it('per controle een eigen onderwerp, en het beleid is er een', () => {
    expect(onderwerpVan(doorBram)).toBe('beleid');
    expect(onderwerpVan(voorstel(uitzetten('2027-03-01')))).toBe('toets');
  });
});
