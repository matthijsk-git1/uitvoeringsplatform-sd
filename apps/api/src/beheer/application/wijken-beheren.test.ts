import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { BeheerGeweigerd, GeenBeheerder, NietGevonden } from './beheerhandeling.js';
import { GeheugenBeheeropslag } from './geheugen-beheeropslag.testhulp.js';
import type { Beheerder } from './poorten.js';
import { WIJKEN_VELDEN, WijkenBeheren } from './wijken-beheren.js';

// R-082: de beheerder koppelt een wijk aan een team (ADR-0027, aanvulling 2026-12-29), met een opslag in het geheugen. Synthetisch.
const namen = ['vlietdorp', 'heuvelstad'];
const vlietdorp = parseGemeente('vlietdorp', namen);
const heuvelstad = parseGemeente('heuvelstad', namen);
const BRAM: Beheerder = { id: 'u-bram', gemeente: vlietdorp, rollen: ['beheerder'] };
const LOTTE: Beheerder = { ...BRAM, id: 'u-lotte' };
const VANDAAG = kalenderdatum('2027-02-15');
const MAART = kalenderdatum('2027-03-01');
const KREEK = '051801';
const NOORD = { id: 'noord', naam: 'Team Noord' };
const ZUID = { id: 'zuid', naam: 'Team Zuid' };

let opslag: GeheugenBeheeropslag;
let beheer: WijkenBeheren;

beforeEach(() => {
  opslag = new GeheugenBeheeropslag();
  opslag.nu = () => new Date('2027-02-15T09:00:00Z');
  beheer = new WijkenBeheren(opslag, () => opslag.nu().toISOString());
  const s = opslag.stand(vlietdorp);
  s.medewerkers.push({ id: 'u-bram', naam: 'Bram Synthetisch' }, { id: 'u-lotte', naam: 'Lotte Synthetisch' });
  s.teams.push(
    { ...ZUID, domein: 'wmo' },
    { ...NOORD, domein: 'wmo' },
    { id: 'leeg', naam: 'Team Leeg', domein: 'wmo' },
    { id: 'jeugd', naam: 'Team Jeugd', domein: 'jeugd' },
  );
  s.leden.push(
    { team: 'noord', medewerker: 'tl-1', rol: 'teamleider' },
    { team: 'zuid', medewerker: 'tl-2', rol: 'teamleider' },
    { team: 'leeg', medewerker: 'c-1', rol: 'consulent' },
    { team: 'jeugd', medewerker: 'tl-3', rol: 'jeugdteamleider' },
  );
  s.ontvangend.wmo = 'zuid';
  s.verdeelregels.push({
    id: 'r-1',
    versie: 1,
    team: 'noord',
    soort: 'caseload',
    geldtVan: null,
    ingetrokken: false,
  });
  s.wijktabel = {
    peildatum: kalenderdatum('2026-08-01'),
    wijken: [
      { code: KREEK, naam: 'Kreek', vervallen: false },
      { code: '051802', naam: 'Duin', vervallen: false },
      { code: '051899', naam: 'Oude Haven', vervallen: true },
    ],
  };
});

const handelingen = () => opslag.audit.map(({ regel }) => regel.handeling);
const geweigerd = async (werk: Promise<unknown>) =>
  werk.then(
    () => 'gelukt',
    (fout: unknown) => (fout instanceof BeheerGeweigerd ? fout.reden : String(fout)),
  );
const wijk = async (code = KREEK) => (await beheer.bekijken(BRAM)).wijken.find((w) => w.wijkcode === code);

describe('de wijken beheren (R-082)', () => {
  it('GC-288: koppelen, plannen en intrekken; wie een oude stand zag, overschrijft niets', async () => {
    const eerst = await beheer.bekijken(BRAM);
    expect(eerst.wijken.map((w) => [w.naam, w.team])).toEqual([
      ['Duin', null],
      ['Kreek', null],
    ]);
    expect([eerst.teams, eerst.zonderWijk, eerst.peildatum]).toEqual([
      [
        { ...NOORD, verdeling: 'caseload' },
        { ...ZUID, verdeling: 'geen' },
      ],
      ZUID,
      '2026-08-01',
    ]);
    expect(eerst.teams.map((t) => t.naam)).toEqual(['Team Noord', 'Team Zuid']);

    const vandaag = { team: 'noord', ingangsdag: kalenderdatum('2027-02-15') };
    const gekoppeld = await beheer.koppel(BRAM, '051801', { ...vandaag, versie: 0 });
    const kreek = { wijkcode: KREEK, naam: 'Kreek', vervallen: false, team: NOORD };
    expect(gekoppeld).toEqual({ ...kreek, gepland: [], versie: 1 });
    const straks = { team: 'zuid', ingangsdag: kalenderdatum('2027-03-01') };
    const gepland = await beheer.koppel(BRAM, KREEK, { ...straks, versie: 1 });
    expect(gepland).toEqual({ ...kreek, gepland: [{ ingangsdag: MAART, team: ZUID }], versie: 2 });
    expect(await beheer.trekIn(BRAM, KREEK, { ingangsdag: MAART, versie: 2 })).toEqual({
      ...kreek,
      gepland: [],
      versie: 3,
    });

    const koppel = (code: string, wens: { team: string | null; ingangsdag: typeof MAART; versie: number }) =>
      geweigerd(beheer.koppel(BRAM, code, wens));
    const gisteren = kalenderdatum('2027-02-14');
    expect(await koppel(KREEK, { team: 'zuid', ingangsdag: gisteren, versie: 3 })).toBe('dag in het verleden');
    expect(await koppel(KREEK, { ...vandaag, versie: 3 })).toBe('niets veranderd');
    expect(await koppel(KREEK, { team: 'leeg', ingangsdag: MAART, versie: 3 })).toBe('team zonder teamleider');
    expect(await koppel('051899', { ...vandaag, versie: 0 })).toBe('wijk vervallen');
    expect(await geweigerd(beheer.trekIn(BRAM, KREEK, { ingangsdag: MAART, versie: 3 }))).toBe(
      'geen geplande wijziging',
    );
    for (const [code, team] of [
      [KREEK, 'jeugd'],
      [KREEK, 'weg'],
      ['051877', 'noord'],
    ] as const)
      await expect(beheer.koppel(BRAM, code, { team, ingangsdag: MAART, versie: 3 })).rejects.toBeInstanceOf(
        NietGevonden,
      );

    await beheer.koppel(LOTTE, KREEK, { ...straks, versie: 3 });
    expect(await koppel(KREEK, { team: null, ingangsdag: MAART, versie: 3 })).toBe('intussen gewijzigd');
    expect((await wijk())?.gepland).toEqual([{ ingangsdag: MAART, team: ZUID }]);

    const { wijzigingen } = await beheer.bekijken(BRAM);
    expect(wijzigingen.map((w) => [w.door?.naam, w.soort, w.team?.naam ?? null, w.ingangsdag])).toEqual([
      ['Lotte Synthetisch', 'vastgelegd', 'Team Zuid', '2027-03-01'],
      ['Bram Synthetisch', 'ingetrokken', null, '2027-03-01'],
      ['Bram Synthetisch', 'vastgelegd', 'Team Zuid', '2027-03-01'],
      ['Bram Synthetisch', 'vastgelegd', 'Team Noord', '2027-02-15'],
    ]);
  });

  it('een wijk kan ook van een team af, en een vervallen wijk blijft te zien zolang er een team bij hoort', async () => {
    const vanaf = { geldtVan: kalenderdatum('2026-06-01'), ingetrokken: false, actor: null, tijdstip: opslag.nu() };
    opslag.stand(vlietdorp).wijkteams.push({ id: 1, wijkcode: '051899', team: 'noord', ...vanaf });
    expect(await wijk('051899')).toMatchObject({ vervallen: true, team: NOORD });
    const zonder = { team: null, ingangsdag: VANDAAG, versie: 1 };
    expect(await beheer.koppel(BRAM, '051899', zonder)).toMatchObject({ team: null, versie: 2 });
    expect(await wijk('051899')).toBeUndefined();
  });

  it('een tabel van vijftien maanden oud of ouder heet verouderd; zonder tabel niet', async () => {
    const verouderd = async (peildatum: string | null, nu: string) => {
      const s = opslag.stand(vlietdorp);
      s.wijktabel = { ...s.wijktabel, peildatum: peildatum === null ? null : kalenderdatum(peildatum) };
      opslag.nu = () => new Date(nu);
      return (await beheer.bekijken(BRAM)).verouderd;
    };
    expect(await verouderd('2026-08-01', '2027-10-31T12:00:00Z')).toBe(false);
    expect(await verouderd('2026-08-01', '2027-11-01T12:00:00Z')).toBe(true);
    expect(await verouderd(null, '2027-11-01T12:00:00Z')).toBe(false);
  });

  it('elke keer kijken en elke weigering geeft een auditregel, met het doel inrichting beheren', async () => {
    await beheer.bekijken(BRAM);
    expect(handelingen()).toEqual(['raadplegen', 'geschiedenis raadplegen']);
    await geweigerd(beheer.trekIn(BRAM, KREEK, { ingangsdag: MAART, versie: 0 }));
    expect(opslag.audit.at(-1)?.regel).toMatchObject({
      actor: 'u-bram',
      objecttype: 'wijkteam',
      objectId: KREEK,
      doel: 'inrichting beheren',
    });
    expect(opslag.audit).toHaveLength(3);
  });

  it.each([['consulent'], ['teamleider'], ['besluitvormer'], ['goedkeurder'], ['jeugdteamleider'], ['inwoner']])(
    'de rol %s mag er niet bij, zonder auditregel',
    async (rol) => {
      const ander = { ...BRAM, rollen: [rol] };
      const wens = { team: 'noord', ingangsdag: VANDAAG, versie: 0 };
      await expect(beheer.bekijken(ander)).rejects.toBeInstanceOf(GeenBeheerder);
      await expect((async () => beheer.koppel(ander, KREEK, wens))()).rejects.toBeInstanceOf(GeenBeheerder);
      expect(opslag.audit).toEqual([]);
    },
  );

  it('de andere gemeente ziet niets, en kan er niets aan wijzigen', async () => {
    await beheer.koppel(BRAM, KREEK, { team: 'noord', ingangsdag: VANDAAG, versie: 0 });
    const elders = { ...BRAM, gemeente: heuvelstad };
    expect(await beheer.bekijken(elders)).toMatchObject({ peildatum: null, wijken: [], wijzigingen: [], teams: [] });
    await expect(beheer.koppel(elders, KREEK, { team: null, ingangsdag: VANDAAG, versie: 0 })).rejects.toBeInstanceOf(
      NietGevonden,
    );
  });

  it('is een ander bezig met dezelfde wijk, dan verandert er niets', async () => {
    opslag.bezet = true;
    const wens = { team: 'noord', ingangsdag: VANDAAG, versie: 0 };
    await expect(beheer.koppel(BRAM, KREEK, wens)).rejects.toBeInstanceOf(MeldingBezet);
    expect(opslag.stand(vlietdorp).wijkteams).toEqual([]);
  });

  it('het antwoord heeft alleen de vaste velden (BE-I1)', async () => {
    await beheer.koppel(BRAM, KREEK, { team: 'noord', ingangsdag: MAART, versie: 0 });
    const overzicht = await beheer.bekijken(BRAM);
    expect(Object.keys(overzicht).sort()).toEqual([...WIJKEN_VELDEN.overzicht].sort());
    expect(Object.keys(overzicht.teams[0] ?? {}).sort()).toEqual([...WIJKEN_VELDEN.team].sort());
    expect(Object.keys(overzicht.wijken[0] ?? {}).sort()).toEqual([...WIJKEN_VELDEN.wijk].sort());
    expect(Object.keys(overzicht.wijzigingen[0] ?? {}).sort()).toEqual([...WIJKEN_VELDEN.wijziging].sort());
  });
});
