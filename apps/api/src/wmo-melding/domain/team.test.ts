import { describe, expect, it } from 'vitest';
import { isTeamleiderVanTeam, parseTeamrol, teamsAlsTeamleider } from './team.js';

describe('R-022 teamleiderschap per team (besluiten-teamleider T1, T5)', () => {
  it('teamleider van een team met de rol teamleider in dat team, ook naast de rol consulent', () => {
    expect(isTeamleiderVanTeam(['teamleider'])).toBe(true);
    expect(isTeamleiderVanTeam(['consulent', 'teamleider'])).toBe(true);
  });

  it('lid met alleen de rol consulent, of geen lid: geen teamleider van dat team', () => {
    expect(isTeamleiderVanTeam(['consulent'])).toBe(false);
    expect(isTeamleiderVanTeam([])).toBe(false);
  });

  it('teamleider van de teams met een lidmaatschap als teamleider', () => {
    expect(
      teamsAlsTeamleider([
        { team: 'noord', rol: 'teamleider' },
        { team: 'oost', rol: 'teamleider' },
      ]),
    ).toEqual(['noord', 'oost']);
  });

  it('lid zijn met de rol consulent maakt je geen teamleider van dat team', () => {
    expect(
      teamsAlsTeamleider([
        { team: 'noord', rol: 'teamleider' },
        { team: 'zuid', rol: 'consulent' },
      ]),
    ).toEqual(['noord']);
  });

  it('beide rollen in hetzelfde team: één keer teamleider van dat team', () => {
    expect(
      teamsAlsTeamleider([
        { team: 'noord', rol: 'consulent' },
        { team: 'noord', rol: 'teamleider' },
      ]),
    ).toEqual(['noord']);
  });

  it('zonder lidmaatschap als teamleider: geen teams', () => {
    expect(teamsAlsTeamleider([])).toEqual([]);
    expect(teamsAlsTeamleider([{ team: 'zuid', rol: 'consulent' }])).toEqual([]);
  });

  it('een onbekende rol in een team wordt geweigerd', () => {
    expect(parseTeamrol('teamleider')).toBe('teamleider');
    expect(() => parseTeamrol('beheerder')).toThrow(/Onbekende rol/);
  });
});
