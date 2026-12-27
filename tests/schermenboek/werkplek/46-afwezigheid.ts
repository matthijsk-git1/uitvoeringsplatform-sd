import type { Page } from 'playwright';
import { niemandAfwezig, tweeAfwezig } from '../../../apps/werkplek/src/voorbeelden/afwezigheid.ts';
import { teamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { mijnTeams } from '../../../apps/werkplek/src/voorbeelden/mijn-teams.ts';
import { type Antwoord, ok, type Scherm } from '../scherm.ts';

// Afwezigheid (R-009, AUD-069): de teamleider legt van een consulent in een eigen team de eerste en de laatste dag vast. Geen veld voor een
// reden. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/AfwezigheidScherm.test.tsx`).

const TEAMS = 'GET /api/mijn-teams';
const LIJST = 'GET /api/teams/noord/afwezigheid';
const VASTLEGGEN = 'POST /api/teams/noord/afwezigheid';
const ADRES = '/team/afwezigheid';
const bff = { [TEAMS]: ok({ teams: mijnTeams.teams.slice(0, 1) }), [LIJST]: ok(tweeAfwezig) };

const ongeldig = (reden: string): Antwoord => ({
  status: 422,
  lichaam: { message: `Ongeldige invoer: ${reden}`, error: 'Unprocessable Entity', statusCode: 422, reden },
});

const tabel = (pagina: Page) => pagina.getByRole('table');
const knop = (pagina: Page, naam: string) => pagina.getByRole('button', { name: naam });

/** Daan, van 11 tot en met 15 januari. */
async function legVast(pagina: Page): Promise<void> {
  const formulier = pagina.getByRole('form', { name: 'Afwezigheid vastleggen' });
  await formulier.getByRole('combobox', { name: 'Consulent' }).selectOption('C-20');
  await formulier.getByLabel('Eerste dag').fill('2027-01-11');
  await formulier.getByLabel('Laatste dag').fill('2027-01-15');
  await formulier.getByRole('button', { name: 'Vastleggen' }).click();
}

export const scherm: Scherm = {
  titel: 'Afwezigheid',
  wie: teamleider,
  toestanden: [
    {
      naam: 'lijst',
      beschrijving:
        'Wie in het team afwezig is of dat nog wordt, met daaronder het formulier; de laatste dag mag nog onbekend zijn',
      adres: ADRES,
      bff,
      klaar: tabel,
    },
    {
      naam: 'niemand',
      beschrijving: 'Teamleider van twee teams, Team Noord gekozen: er is niemand afwezig',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnTeams), [LIJST]: ok(niemandAfwezig) },
      handeling: async (pagina) => {
        await pagina.getByRole('combobox', { name: 'Team' }).selectOption('noord');
      },
      klaar: (pagina) => pagina.getByText('Er is nu niemand afwezig, en er staat niets gepland.'),
    },
    {
      naam: 'vastgelegd',
      beschrijving: 'Vastgelegd: wie er afwezig is en wanneer; het formulier leeg',
      adres: ADRES,
      bff: { ...bff, [VASTLEGGEN]: ok(tweeAfwezig.afwezigheden[1]) },
      handeling: legVast,
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Daan Synthetisch is afwezig van/),
    },
    {
      naam: 'valt-samen',
      beschrijving: 'Er staat al een afwezigheid in deze periode: de API weigert (422) en dat staat bij het veld',
      adres: ADRES,
      bff: { ...bff, [VASTLEGGEN]: ongeldig('valt samen met een andere afwezigheid') },
      handeling: legVast,
      klaar: (pagina) => pagina.getByText(/^In deze periode staat al een afwezigheid/),
    },
    {
      naam: 'laatste-dag-wijzigen',
      beschrijving: 'De laatste dag van Fatima wijzigen, onder de rij',
      adres: ADRES,
      bff,
      handeling: (pagina) => knop(pagina, 'Laatste dag wijzigen van Fatima Synthetisch').click(),
      klaar: (pagina) => knop(pagina, 'Opslaan'),
    },
    {
      naam: 'verwijderen',
      beschrijving: 'De vraag voordat een afwezigheid wordt verwijderd',
      adres: ADRES,
      bff,
      handeling: (pagina) => knop(pagina, 'Verwijderen: Fatima Synthetisch').click(),
      klaar: (pagina) => knop(pagina, 'Ja, verwijderen'),
    },
  ],
};
