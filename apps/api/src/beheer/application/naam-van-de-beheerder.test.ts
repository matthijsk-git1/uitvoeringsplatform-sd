import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { BeheerGeweigerd } from './beheerhandeling.js';
import { ControlesBeheren } from './controles-beheren.js';
import { GeheugenBeheeropslag } from './geheugen-beheeropslag.testhulp.js';
import type { Beheerder } from './poorten.js';
import { TeamsBeheren } from './teams-beheren.js';
import { VoorstellenGoedkeuren } from './voorstellen-goedkeuren.js';

// R-023 en ADR-0034, aanvulling 2026-12-29: bij een wijziging staat de naam uit de inlog van wie haar deed. Synthetisch.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const heuvelstad = parseGemeente('heuvelstad', ['vlietdorp', 'heuvelstad']);
const BRAM: Beheerder = { id: 'u-bram', gemeente: vlietdorp, rollen: ['beheerder'], naam: 'Bram Synthetisch' };
const GIJS: Beheerder = { id: 'u-gijs', gemeente: vlietdorp, rollen: ['goedkeurder'], naam: 'Gijs Synthetisch' };

let opslag: GeheugenBeheeropslag;
let teams: TeamsBeheren;

beforeEach(() => {
  opslag = new GeheugenBeheeropslag();
  teams = new TeamsBeheren(opslag, () => 'oost');
});

const vastgelegd = () => opslag.audit.map((a) => a.regel).filter((r) => r.handeling === 'naam uit de inlog vastleggen');
const door = async () => (await teams.team(BRAM, 'oost')).wijzigingen.map((w) => w.door?.naam);

describe('de naam van de beheerder bij een wijziging', () => {
  it('GC-291: uit de inlog, zonder dat hij medewerker of teamlid wordt; een nieuwe naam geldt ook voor wat er al stond', async () => {
    await teams.maakTeam(BRAM, { naam: 'Team Oost' });
    await teams.hernoemTeam(BRAM, 'oost', { naam: 'Wijkteam Oost' });

    expect(await door()).toEqual(['Bram Synthetisch', 'Bram Synthetisch']);
    expect((await teams.medewerkers(BRAM)).medewerkers).toEqual([]);
    // Eén auditregel, met alleen het ID.
    expect(vastgelegd()).toEqual([
      {
        actor: 'u-bram',
        actortype: 'medewerker',
        handeling: 'naam uit de inlog vastleggen',
        objecttype: 'beheerdernaam',
        objectId: 'u-bram',
        doel: 'toegang inrichten',
      },
    ]);

    await teams.hernoemTeam({ ...BRAM, naam: 'Bram Voorbeeld' }, 'oost', { naam: 'Team Oost' });

    expect(await door()).toEqual(['Bram Voorbeeld', 'Bram Voorbeeld', 'Bram Voorbeeld']);
    expect(vastgelegd()).toHaveLength(2);
    expect(opslag.stand(heuvelstad).beheerdernamen).toEqual({});
  });

  it('ook van wie goedkeurt, met het eigen doel', async () => {
    const nu = () => '2027-02-15T10:00:00.000Z';
    const wens = { controle: 'toets', soort: 'uitzetten', ingangsdag: kalenderdatum('2027-03-01') } as const;
    await new ControlesBeheren(opslag, nu).stelVoor(BRAM, { ...wens, versie: 0, waarom: 'Synthetisch: een proef.' });

    const goedgekeurd = await new VoorstellenGoedkeuren(opslag, nu).keurGoed(GIJS, 1);

    expect([goedgekeurd.door.naam, goedgekeurd.afgehandeld?.door.naam]).toEqual([
      'Bram Synthetisch',
      'Gijs Synthetisch',
    ]);
    expect(vastgelegd().map(({ actor, doel }) => [actor, doel])).toEqual([
      ['u-bram', 'inrichting beheren'],
      ['u-gijs', 'inrichting goedkeuren'],
    ]);
  });

  it('kijken legt niets vast', async () => {
    await teams.teams(BRAM);

    expect([opslag.stand(vlietdorp).beheerdernamen, vastgelegd()]).toEqual([{}, []]);
  });

  it.each([
    ['geen naam', undefined],
    ['een lege naam', '  '],
    ['een te lange naam', 'x'.repeat(201)],
  ])(
    'geeft de inlogdienst %s, dan lukt de wijziging en telt de naam die een beheerder invulde',
    async (_omschrijving, naam) => {
      const beheerder: Beheerder = {
        id: 'u-lies',
        gemeente: vlietdorp,
        rollen: ['beheerder'],
        ...(naam !== undefined && { naam }),
      };

      await teams.maakTeam(beheerder, { naam: 'Team Oost' });
      expect(await door()).toEqual([null]);
      expect(vastgelegd()).toEqual([]);

      await teams.voegMedewerkerToe(BRAM, { id: 'u-lies', naam: 'Lies Synthetisch' });
      expect(await door()).toEqual(['Lies Synthetisch']);
    },
  );

  it('ook bij een geweigerde poging blijft de weigering een weigering', async () => {
    await expect(teams.maakTeam(BRAM, { naam: ' ' })).rejects.toBeInstanceOf(BeheerGeweigerd);
    expect(opslag.audit.map((a) => a.regel.handeling)).toEqual([
      'naam uit de inlog vastleggen',
      'team aanmaken geweigerd',
    ]);
  });
});
