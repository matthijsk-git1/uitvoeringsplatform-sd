import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  geldendWijkteam,
  geplandeWijkteams,
  laatsteWijknummer,
  teamOp,
  waaromBijTeam,
  type Wijkgegevens,
  type Wijkteamrij,
} from './wijkteam.js';

// R-082. De wijkcodes zijn verzonnen.
const rij = (id: number, dag: string, team: string | null, deel: Partial<Wijkteamrij> = {}): Wijkteamrij => ({
  id,
  wijkcode: '051801',
  geldtVan: kalenderdatum(dag),
  team,
  ingetrokken: false,
  ...deel,
});
const op = (dag: string) => kalenderdatum(dag);

describe('welk team een wijk op een dag heeft (R-082)', () => {
  it('GC-287: de laatste ingangsdag telt, en op dezelfde dag wat het laatst is vastgelegd', () => {
    const rijen = [
      rij(1, '2027-01-04', 'noord'),
      rij(2, '2027-03-01', 'oost'),
      rij(3, '2027-03-01', 'zuid'),
      rij(4, '2027-04-01', null),
      rij(5, '2027-05-01', 'noord'),
      rij(6, '2027-05-01', null, { ingetrokken: true }),
      rij(7, '2027-01-04', 'oost', { wijkcode: '051802' }),
    ];
    const team = (dag: string) => teamOp(rijen, '051801', op(dag));

    expect(team('2027-01-03')).toBeNull();
    expect(team('2027-01-04')).toBe('noord');
    expect(team('2027-02-28')).toBe('noord');
    expect(team('2027-03-01')).toBe('zuid');
    expect(team('2027-04-01')).toBeNull();
    expect(team('2027-05-01')).toBeNull();
    expect(geldendWijkteam(rijen, '051801', op('2027-03-15'))?.id).toBe(3);
    expect(geplandeWijkteams(rijen, '051801', op('2027-02-28')).map((r) => r.id)).toEqual([3, 4]);
    expect(laatsteWijknummer(rijen, '051801')).toBe(6);
  });

  it('een wijk waar nooit iets voor is vastgelegd, heeft geen team', () => {
    expect(geldendWijkteam([], '051801', op('2027-03-01'))).toBeUndefined();
    expect(geplandeWijkteams([], '051801', op('2027-03-01'))).toEqual([]);
    expect(laatsteWijknummer([], '051801')).toBe(0);
  });
});

describe('waarom een melding bij dit team ligt (R-082)', () => {
  const waarom = (deel: Partial<Wijkgegevens>) =>
    waaromBijTeam({ wijkuitkomst: null, doorWijk: false, verplaatst: false, ...deel });

  it('GC-290: door de wijk, zonder team bij de wijk, met een onbekende wijk, of door een teamleider', () => {
    expect(waarom({ wijkuitkomst: 'gevonden', doorWijk: true })).toBe('wijk');
    expect(waarom({ wijkuitkomst: 'gevonden' })).toBe('geen team bij de wijk');
    expect(waarom({ wijkuitkomst: 'adres niet in de tabel' })).toBe('wijk onbekend');
    expect(waarom({ wijkuitkomst: 'geen adres' })).toBe('wijk onbekend');
    expect(waarom({ wijkuitkomst: 'gevonden', doorWijk: true, verplaatst: true })).toBe('ander team');
    expect(waarom({ wijkuitkomst: 'geen wijktabel' })).toBeNull();
    expect(waarom({ wijkuitkomst: 'niet bepaald' })).toBeNull();
    expect(waarom({})).toBeNull();
  });
});
