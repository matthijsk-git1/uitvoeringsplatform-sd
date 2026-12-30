import { type Stap, type Stappenoverzicht, stappenSchema } from '../bff/stappen';

// Voorbeelden van "Waar ligt het werk" (`GET /api/teamwerkvoorraad/stappen`, R-083; bij Jeugd en bijzondere bijstand
// `GET /api/jeugd/teams/stappen` en `GET /api/inkomen/teams/stappen`). Alleen synthetisch, met vaste datums. Elke andere export
// dan `schema` is een voorbeeld.

export const schema = stappenSchema;

const peildatum = '2026-11-16';
const terugblikVanaf = '2026-08-17';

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
type Team = Stappenoverzicht['teams'][number];
/** `[meestal, 9 van de 10]` in dagen; zonder: te weinig zaken. */
type Duurde = readonly [number, number];
const duur = (duurde: Duurde | undefined, aantal: number): Regel['duurde'] =>
  duurde === undefined ? null : { aantal, meestal: duurde[0], negenVanTien: duurde[1] };
const stappen = (tellingen: readonly [Stap, number, number | null, Duurde?][], klaar = 23): Regel[] =>
  tellingen.map(([stap, aantal, langstWachtend, duurde]) => ({
    stap,
    wachtOp: WACHT_OP[stap],
    aantal,
    langstWachtend,
    duurde: duur(duurde, klaar),
  }));
const terugblik = (aantal = 0, ...[geheel, gemeente, inwoner]: Duurde[]): Team['terugblik'] => ({
  geheel: duur(geheel, aantal),
  gemeente: duur(gemeente, aantal),
  inwoner: duur(inwoner, aantal),
});

const noord = {
  id: 'noord',
  naam: 'Team Noord',
  stappen: stappen([
    ['toewijzen', 3, 4, [1, 4]],
    ['onderzoek', 21, 38, [24, 41]],
    ['aanvraag', 9, 52, [8, 30]],
    ['taak', 2, 6],
    ['voorbereiden', 6, 11, [5, 12]],
    ['toetsen', 2, 3, [2, 4]],
    ['vaststellen', 5, 9, [2, 7]],
    ['versturen', 1, 1],
    ['antwoord', 0, null, [3, 6]],
  ]),
  terugblik: terugblik(23, [46, 78], [37, 55], [8, 30]),
};

/** Eén team; alleen bij de aanbieder ligt niets. */
export const stappenVanEenTeam: Stappenoverzicht = { peildatum, terugblikVanaf, teams: [noord] };

/** Twee teams, bij een gemeente die niet toetst; bij Team Zuid ligt nog bijna niets. */
export const stappenVanTweeTeams: Stappenoverzicht = {
  peildatum,
  terugblikVanaf,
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
      terugblik: terugblik(),
    },
  ],
};

/** Teamleider van geen enkel team. */
export const stappenZonderTeam: Stappenoverzicht = { peildatum, terugblikVanaf, teams: [] };

/** Jeugd (R-084 van jeugd): geen onderzoek, aanvraag of toets als eigen stap. */
export const stappenVanJeugd: Stappenoverzicht = {
  peildatum: '2027-03-16',
  terugblikVanaf: '2026-12-17',
  teams: [
    {
      id: 'jeugd',
      naam: 'Team Jeugd',
      stappen: stappen(
        [
          ['toewijzen', 1, 14, [2, 6]],
          ['taak', 1, 3],
          ['voorbereiden', 4, 26, [21, 38]],
          ['vaststellen', 2, 5, [3, 6]],
          ['versturen', 0, null, [1, 3]],
          ['antwoord', 3, 8],
        ],
        11,
      ),
      terugblik: terugblik(11, [28, 47], [28, 47], [0, 0]),
    },
  ],
};

/** Bijzondere bijstand (R-085 van inkomen): met het wachten op stukken en op de betaling. */
export const stappenVanBijstand: Stappenoverzicht = {
  peildatum: '2027-02-22',
  terugblikVanaf: '2026-11-23',
  teams: [
    {
      id: 'inkomen',
      naam: 'Team Inkomen',
      stappen: stappen(
        [
          ['toewijzen', 2, 3, [1, 3]],
          ['taak', 1, 6],
          ['voorbereiden', 5, 12, [9, 16]],
          ['stukken', 3, 17, [10, 21]],
          ['vaststellen', 1, 2, [2, 4]],
          ['versturen', 1, 1, [1, 2]],
          ['betalen', 4, 9, [4, 8]],
        ],
        14,
      ),
      terugblik: terugblik(14, [24, 43], [14, 25], [7, 20]),
    },
  ],
};
