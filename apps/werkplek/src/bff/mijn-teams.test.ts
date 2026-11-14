import { describe, expect, it } from 'vitest';
import { mijnTeams } from '../voorbeelden/mijn-teams';
import { mijnTeamsSchema } from './mijn-teams';

// Het schema volgt precies de vaste velden van `GET /mijn-teams` (`MIJN_TEAMS_VELDEN`, ADR-0034). Komt er in de API
// een veld bij, zoals afwezigheid of een gebruikersnaam, dan weigert de werkplek het antwoord, in plaats van het stil
// weg te laten: dat veld vraagt eerst een besluit (dreigingsmodel `verdelen.md`, I7).

describe('het schema van de eigen teams', () => {
  it('een consulent zonder weergavenaam heeft naam null', () => {
    expect(mijnTeamsSchema.parse(mijnTeams).teams[0]?.consulenten.map((c) => c.naam)).toEqual([
      'Fatima Synthetisch',
      'Daan Synthetisch',
      null,
    ]);
  });

  it.each([
    ['het antwoord', { ...mijnTeams, aantal: 2 }],
    ['een team', { teams: [{ id: 'noord', naam: 'Team Noord', consulenten: [], teamleiders: [] }] }],
    [
      'een consulent',
      { teams: [{ id: 'noord', naam: 'Team Noord', consulenten: [{ id: 'C-15', naam: null, afwezig: true }] }] },
    ],
  ])('een veld erbij in %s: geweigerd', (_, antwoord) => {
    expect(mijnTeamsSchema.safeParse(antwoord).success).toBe(false);
  });
});
