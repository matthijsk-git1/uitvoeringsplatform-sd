import { type BeheerTeamMetWijzigingen, beheerTeamMetWijzigingenSchema, type Teamwijziging } from '../bff/beheer';
import { beheerTeams, teamsVanTweeDomeinen } from './beheer';

// Voorbeelden van één team zoals de beheerder het ziet (`GET /api/beheer/teams/:team`; R-023, AUD-075): de teams van `./beheer.ts`, met de
// laatste wijzigingen. Bram en Lies zijn beheerders; van Lies staat er geen naam bij de medewerkers. Alleen synthetische namen.

export const schema = beheerTeamMetWijzigingenSchema;

const teamMet = (teams: typeof beheerTeams, id: string) => {
  const team = teams.teams.find((t) => t.id === id);
  if (!team) throw new Error(`geen voorbeeldteam ${id}`);
  return team;
};

const BRAM = { id: '1a2b3c4d-0000-4000-8000-000000000021', naam: 'Bram Synthetisch' };
const LIES = { id: '1a2b3c4d-0000-4000-8000-000000000022', naam: null };
const FATIMA = { id: '1a2b3c4d-0000-4000-8000-000000000002', naam: 'Fatima Synthetisch' };
const TARA = { id: '1a2b3c4d-0000-4000-8000-000000000001', naam: 'Tara Synthetisch' };
const DAAN = { id: '1a2b3c4d-0000-4000-8000-000000000003', naam: 'Daan Synthetisch' };
const ZONDER_NAAM = { id: '1a2b3c4d-0000-4000-8000-000000000004', naam: null };
const niets = { naam: null, naamOud: null, lid: null, rol: null };

const wijzigingenVanNoord: Teamwijziging[] = [
  {
    ...niets,
    tijdstip: '2026-11-13T14:20:00Z',
    soort: 'lidmaatschap beeindigd',
    door: BRAM,
    lid: DAAN,
    rol: 'consulent',
  },
  {
    ...niets,
    tijdstip: '2026-11-12T09:05:00Z',
    soort: 'lid toegevoegd',
    door: LIES,
    lid: ZONDER_NAAM,
    rol: 'consulent',
  },
  { ...niets, tijdstip: '2026-11-10T08:30:00Z', soort: 'nieuwe zaken hier', door: BRAM },
  {
    ...niets,
    tijdstip: '2026-11-09T15:00:00Z',
    soort: 'naam gewijzigd',
    door: BRAM,
    naam: 'Team Noord',
    naamOud: 'Noord',
  },
  { ...niets, tijdstip: '2026-11-09T14:45:00Z', soort: 'lid toegevoegd', door: BRAM, lid: FATIMA, rol: 'consulent' },
  { ...niets, tijdstip: '2026-11-09T14:40:00Z', soort: 'lid toegevoegd', door: null, lid: TARA, rol: 'teamleider' },
  { ...niets, tijdstip: '2026-11-09T14:30:00Z', soort: 'team aangemaakt', door: BRAM, naam: 'Noord' },
];

/** Team Noord, met elke soort wijziging op één na, en een wijziging buiten de werkplek om. */
export const teamNoord: BeheerTeamMetWijzigingen = {
  team: teamMet(beheerTeams, 'noord'),
  wijzigingen: wijzigingenVanNoord,
  meer: false,
};

/** Anker: nog zonder leden. Nieuwe meldingen kwamen hier binnen, en nu bij Team Noord. */
export const teamAnker: BeheerTeamMetWijzigingen = {
  team: teamMet(beheerTeams, 'anker'),
  wijzigingen: [{ ...niets, tijdstip: '2026-11-10T08:30:00Z', soort: 'nieuwe zaken elders', door: BRAM }],
  meer: false,
};

/** Een Jeugdteam van vóór de geschiedenis: er is niets veranderd. */
export const teamJeugd: BeheerTeamMetWijzigingen = {
  team: teamMet(teamsVanTweeDomeinen, 'jeugd'),
  wijzigingen: [],
  meer: false,
};

/** Een nieuw team van Inkomen, nog zonder leden (R-072 van inkomen). */
export const teamInkomen: BeheerTeamMetWijzigingen = {
  team: { id: 'inkomen', naam: 'Team Inkomen', domein: 'inkomen', ontvangtNieuweZaken: false, leden: [] },
  wijzigingen: [],
  meer: false,
};
