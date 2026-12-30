import { type Stap, type Stappenoverzicht, stappenSchema } from '../bff/stappen';

// Voorbeelden van "Waar ligt het werk" (`GET /api/teamwerkvoorraad/stappen`, R-083; bij Jeugd en bijzondere bijstand
// `GET /api/jeugd/teams/stappen` en `GET /api/inkomen/teams/stappen`). Alleen synthetisch, met vaste datums. Elke andere export
// dan `schema` is een voorbeeld.

export const schema = stappenSchema;

const peildatum = '2026-11-16';

type Regel = Stappenoverzicht['teams'][number]['stappen'][number];
const WACHT_OP: Record<Stap, Regel['wachtOp']> = {
  toewijzen: 'teamleider',
  onderzoek: 'consulent',
  aanvraag: 'inwoner',
  taak: 'consulent',
  voorbereiden: 'consulent',
  stukken: 'inwoner',
  toetsen: 'toetser',
  vaststellen: 'besluitvormer',
  versturen: 'consulent',
  antwoord: 'aanbieder',
  betalen: 'uitkeringsadministrateur',
};
const stappen = (tellingen: readonly [Stap, number, number | null][]): Regel[] =>
  tellingen.map(([stap, aantal, langstWachtend]) => ({ stap, wachtOp: WACHT_OP[stap], aantal, langstWachtend }));

const noord = {
  id: 'noord',
  naam: 'Team Noord',
  stappen: stappen([
    ['toewijzen', 3, 4],
    ['onderzoek', 21, 38],
    ['aanvraag', 9, 52],
    ['taak', 2, 6],
    ['voorbereiden', 6, 11],
    ['toetsen', 2, 3],
    ['vaststellen', 5, 9],
    ['versturen', 1, 1],
    ['antwoord', 0, null],
  ]),
};

/** Eén team; alleen bij de aanbieder ligt niets. */
export const stappenVanEenTeam: Stappenoverzicht = { peildatum, teams: [noord] };

/** Twee teams, bij een gemeente die niet toetst; bij Team Zuid ligt nog bijna niets. */
export const stappenVanTweeTeams: Stappenoverzicht = {
  peildatum,
  teams: [
    { ...noord, stappen: noord.stappen.filter((s) => s.stap !== 'toetsen') },
    {
      id: 'zuid',
      naam: 'Team Zuid',
      stappen: stappen([
        ['toewijzen', 1, 0],
        ['onderzoek', 0, null],
        ['aanvraag', 0, null],
        ['taak', 0, null],
        ['voorbereiden', 0, null],
        ['vaststellen', 0, null],
        ['versturen', 0, null],
        ['antwoord', 0, null],
      ]),
    },
  ],
};

/** Teamleider van geen enkel team. */
export const stappenZonderTeam: Stappenoverzicht = { peildatum, teams: [] };

/** Jeugd (R-084 van jeugd): geen onderzoek, aanvraag of toets als eigen stap. */
export const stappenVanJeugd: Stappenoverzicht = {
  peildatum: '2027-03-16',
  teams: [
    {
      id: 'jeugd',
      naam: 'Team Jeugd',
      stappen: stappen([
        ['toewijzen', 1, 14],
        ['taak', 1, 3],
        ['voorbereiden', 4, 26],
        ['vaststellen', 2, 5],
        ['versturen', 0, null],
        ['antwoord', 3, 8],
      ]),
    },
  ],
};

/** Bijzondere bijstand (R-085 van inkomen): met het wachten op stukken en op de betaling. */
export const stappenVanBijstand: Stappenoverzicht = {
  peildatum: '2027-02-22',
  teams: [
    {
      id: 'inkomen',
      naam: 'Team Inkomen',
      stappen: stappen([
        ['toewijzen', 2, 3],
        ['taak', 1, 6],
        ['voorbereiden', 5, 12],
        ['stukken', 3, 17],
        ['vaststellen', 1, 2],
        ['versturen', 1, 1],
        ['betalen', 4, 9],
      ]),
    },
  ],
};
