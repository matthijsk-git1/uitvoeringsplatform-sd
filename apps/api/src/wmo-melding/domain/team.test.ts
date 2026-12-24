import { describe, expect, it } from 'vitest';
import { opNaamDanId } from '../../volgorde.js';
import { consulentenVan, isTeamleiderVanTeam, type LidMetNaam, parseTeamrol, teamsAlsTeamleider } from './team.js';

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

describe('de consulenten van een team, voor herverdelen en overdragen (ADR-0034; R-022, T3)', () => {
  const lid = (team: string, medewerker: string, rol: LidMetNaam['rol'], naam: string | null): LidMetNaam => ({
    team,
    medewerker,
    rol,
    naam,
  });

  it('alleen de leden met de rol consulent in dát team', () => {
    const leden = [
      lid('noord', 'u-fatima', 'consulent', 'Fatima Synthetisch'),
      lid('noord', 'u-tara', 'teamleider', 'Tara Synthetisch'),
      lid('zuid', 'u-daan', 'consulent', 'Daan Synthetisch'),
    ];

    expect(consulentenVan('noord', leden)).toEqual([{ id: 'u-fatima', naam: 'Fatima Synthetisch' }]);
  });

  it('wie alleen teamleider is, staat er niet bij; wie beide rollen heeft wel, één keer', () => {
    const leden = [
      lid('noord', 'u-tara', 'teamleider', 'Tara Synthetisch'),
      lid('noord', 'u-hanna', 'teamleider', 'Hanna Synthetisch'),
      lid('noord', 'u-hanna', 'consulent', 'Hanna Synthetisch'),
    ];

    expect(consulentenVan('noord', leden)).toEqual([{ id: 'u-hanna', naam: 'Hanna Synthetisch' }]);
  });

  it('op naam in Nederlandse volgorde, bij gelijke naam op ID, zonder naam achteraan op ID', () => {
    const leden = [
      lid('noord', 'u-3', 'consulent', null),
      lid('noord', 'u-9', 'consulent', 'daan Synthetisch'),
      lid('noord', 'u-2', 'consulent', 'Émile Synthetisch'),
      lid('noord', 'u-8', 'consulent', 'Fatima Synthetisch'),
      lid('noord', 'u-1', 'consulent', null),
      lid('noord', 'u-7', 'consulent', 'Fatima Synthetisch'),
      lid('noord', 'u-5', 'consulent', 'de Vries Synthetisch'),
    ];

    expect(consulentenVan('noord', leden).map((c) => c.id)).toEqual(['u-9', 'u-5', 'u-2', 'u-7', 'u-8', 'u-1', 'u-3']);
  });

  it('geen consulenten: een lege lijst', () => {
    expect(consulentenVan('noord', [lid('noord', 'u-tara', 'teamleider', null)])).toEqual([]);
  });

  it('de volgorde is ook die van de teams: op naam, dan op ID', () => {
    const teams = [
      { id: 'b', naam: 'Team Noord' },
      { id: 'c', naam: 'Team Anker' },
      { id: 'a', naam: 'Team Noord' },
    ];

    expect([...teams].sort(opNaamDanId).map((t) => t.id)).toEqual(['c', 'a', 'b']);
  });
});
