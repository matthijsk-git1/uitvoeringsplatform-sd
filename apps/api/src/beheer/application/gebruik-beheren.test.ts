import { beforeEach, describe, expect, it } from 'vitest';
import type { RolInTeam } from '../../autorisatie/domain/teamrollen.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { BeheerGeweigerd, GeenBeheerder } from './beheerhandeling.js';
import { GEBRUIK_VELDEN, GebruikBeheren } from './gebruik-beheren.js';
import { GeheugenBeheeropslag } from './geheugen-beheeropslag.testhulp.js';
import type { Beheerder } from './poorten.js';

// R-087: de beheerder zet het tellen aan of uit en ziet de aantallen (ADR-0054), met een opslag in het geheugen. Synthetisch.
const namen = ['vlietdorp', 'heuvelstad'];
const vlietdorp = parseGemeente('vlietdorp', namen);
const heuvelstad = parseGemeente('heuvelstad', namen);
const BRAM: Beheerder = { id: 'u-bram', gemeente: vlietdorp, rollen: ['beheerder'] };

let opslag: GeheugenBeheeropslag;
let beheer: GebruikBeheren;

beforeEach(() => {
  opslag = new GeheugenBeheeropslag();
  beheer = new GebruikBeheren(opslag);
  const s = opslag.stand(vlietdorp);
  s.teams.push({ id: 'noord', naam: 'Team Noord', domein: 'wmo' }, { id: 'zuid', naam: 'Team Zuid', domein: 'wmo' });
  const lid = (team: string, medewerker: string, rol: RolInTeam) => ({ team, medewerker, rol });
  s.leden.push(
    ...['c-1', 'c-2', 'c-3', 'c-4', 'c-5'].map((c) => lid('noord', c, 'consulent')),
    // Vijf teamleiders in de lijst: een staat er twee keer in, en een logde nooit in.
    ...['t-1', 't-2', 't-3', 't-nooit'].map((t) => lid('noord', t, 'teamleider')),
    lid('zuid', 't-1', 'teamleider'),
  );
  s.ingelogd.push('c-1', 'c-2', 'c-3', 'c-4', 'c-5', 't-1', 't-2', 't-3');
  s.gebruik = {
    tellen: true,
    tellers: [{ week: kalenderdatum('2026-12-07'), soort: 'begonnen', onderwerp: 'besluit', bij: '', aantal: 6 }],
  };
});

const audit = () => opslag.audit.map(({ regel }) => [regel.actor, regel.handeling, regel.objecttype, regel.doel]);

describe('het gebruik van schermen beheren (R-087)', () => {
  it('bekijken: de aantallen, en bij welke rol er te weinig medewerkers zijn, met één auditregel', async () => {
    const overzicht = await beheer.bekijken(BRAM);

    expect([overzicht.tellen, overzicht.minstens, overzicht.maanden.map((m) => m.maand)]).toEqual([
      true,
      5,
      ['2026-12'],
    ]);
    expect(overzicht.groepen.filter((g) => g.genoeg)).toEqual([{ rol: 'consulent', genoeg: true }]);
    expect(audit()).toEqual([['u-bram', 'raadplegen', 'gebruik', 'inrichting beheren']]);
  });

  it('alleen vaste velden: nergens een medewerker, een team, een zaak of een tijdstip', async () => {
    const overzicht = await beheer.bekijken(BRAM);
    const [maand] = overzicht.maanden;
    const velden = (waarde: object | undefined) => Object.keys(waarde ?? {}).sort();
    expect([
      velden(overzicht),
      velden(overzicht.groepen[0]),
      velden(maand),
      velden(maand?.schermen[0]),
      velden(maand?.formulieren[0]),
    ]).toEqual(
      (['overzicht', 'groep', 'maand', 'scherm', 'formulier'] as const).map((deel) => [...GEBRUIK_VELDEN[deel]].sort()),
    );
    expect(JSON.stringify(overzicht)).not.toMatch(/c-1|t-1|noord/);
  });

  it('uitzetten gooit de tellers weg, met een eigen auditregel', async () => {
    expect(await beheer.zet(BRAM, false)).toMatchObject({ tellen: false, maanden: [] });
    expect(opslag.stand(vlietdorp).gebruik).toEqual({ tellen: false, tellers: [] });
    expect(audit()).toContainEqual(['u-bram', 'gebruikstellers weggooien', 'gebruik', 'inrichting beheren']);
  });

  it('aanzetten laat staan wat er is; was een collega eerder, dan een weigering', async () => {
    expect(await beheer.zet({ ...BRAM, gemeente: heuvelstad }, true)).toMatchObject({ tellen: true, maanden: [] });

    const weigering = await beheer.zet(BRAM, true).catch((fout: unknown) => fout);
    expect(weigering).toBeInstanceOf(BeheerGeweigerd);
    expect((weigering as BeheerGeweigerd).reden).toBe('intussen gewijzigd');
    expect(opslag.stand(vlietdorp).gebruik.tellers).toHaveLength(1);
    expect(audit()).toContainEqual(['u-bram', 'gebruik tellen aanzetten geweigerd', 'gebruik', 'inrichting beheren']);
  });

  it('zonder de rol beheerder: geweigerd, zonder auditregel', async () => {
    const consulent = { ...BRAM, rollen: ['consulent'] };
    await expect(beheer.bekijken(consulent)).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.zet(consulent, false)).rejects.toBeInstanceOf(GeenBeheerder);
    expect(opslag.audit).toEqual([]);
  });
});
