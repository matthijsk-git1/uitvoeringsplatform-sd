import type { Page } from 'playwright';
import { teamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { mijnTeams } from '../../../apps/werkplek/src/voorbeelden/mijn-teams.ts';
import { drieOvergedragen, nietsOvergedragen } from '../../../apps/werkplek/src/voorbeelden/overdragen.ts';
import { type Antwoord, ok, type Scherm } from '../scherm.ts';

// Werk overdragen (T3): het werk van een consulent in één keer naar een andere consulent in hetzelfde team, met een
// reden. Het team (alleen bij meer dan één), van wie en naar wie op naam uit de eigen teams (ADR-0034). Het scherm
// toetst niets zelf (beslispunt D): de weigeringen van de API bij het veld. Daarna het aantal en de nummers. De
// voorbeelden zijn die van de componenttests (`apps/werkplek/src/OverdragenScherm.test.tsx`).

const TEAMS = 'GET /api/mijn-teams';
const OVERDRAGEN = `POST /api/teams/${drieOvergedragen.team}/overdragen`;
const ADRES = '/team/overdragen';

/** Een 422 zoals de API hem geeft: de zin en de fout als reden (ADR-0028, aanvulling 2026-12-04). */
const ongeldig = (fout: string): Antwoord => ({
  status: 422,
  lichaam: { message: `Ongeldige invoer: ${fout}`, error: 'Unprocessable Entity', statusCode: 422, reden: fout },
});

const formulier = (pagina: Page) => pagina.getByRole('form', { name: 'Werk overdragen' });
const keuzelijst = (pagina: Page, naam: string) => formulier(pagina).getByRole('combobox', { name: naam });

/** Kiest Team Noord, van Fatima naar deze consulent, met deze reden (of geen). */
async function vulIn(pagina: Page, { naar = 'C-20', reden }: { naar?: string; reden?: string } = {}): Promise<void> {
  await keuzelijst(pagina, 'Team').selectOption(drieOvergedragen.team);
  await keuzelijst(pagina, 'Van consulent').selectOption('C-15');
  await keuzelijst(pagina, 'Naar consulent').selectOption(naar);
  if (reden) await keuzelijst(pagina, 'Reden').selectOption(reden);
}

const bevestig = (pagina: Page) => formulier(pagina).getByRole('button', { name: 'Overdragen' }).click();

/** Vult in en bevestigt. */
const draagOver =
  (keuze: { naar?: string; reden?: string } = { reden: 'afwezig' }) =>
  async (pagina: Page): Promise<void> => {
    await vulIn(pagina, keuze);
    await bevestig(pagina);
  };

export const scherm: Scherm = {
  titel: 'Werk overdragen',
  wie: teamleider,
  toestanden: [
    {
      naam: 'leeg',
      beschrijving:
        'Een teamleider van twee teams: eerst het team kiezen, dan van wie en naar wie, de reden en de toelichting',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnTeams) },
      klaar: (pagina) => keuzelijst(pagina, 'Team'),
    },
    {
      naam: 'ingevuld',
      beschrijving: 'Team Noord, van Fatima naar Daan, met de reden Afwezig: de consulenten van dat team op naam',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnTeams) },
      handeling: (pagina) => vulIn(pagina, { reden: 'afwezig' }),
      klaar: (pagina) => keuzelijst(pagina, 'Reden'),
    },
    {
      naam: 'een-team',
      beschrijving: 'Teamleider van één team: geen keuze voor het team, het staat erbij',
      adres: ADRES,
      bff: { [TEAMS]: ok({ teams: mijnTeams.teams.slice(0, 1) }) },
      klaar: (pagina) => formulier(pagina).getByText(/^Het werk gaat over binnen/),
    },
    {
      naam: 'overgedragen',
      beschrijving: 'Overgedragen: hoeveel meldingen, van wie, naar wie en hun nummers; het formulier leeg',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnTeams), [OVERDRAGEN]: ok(drieOvergedragen) },
      handeling: draagOver(),
      klaar: (pagina) => pagina.getByRole('status').getByText(/zijn overgedragen aan Daan Synthetisch/),
    },
    {
      naam: 'niets-overgedragen',
      beschrijving: 'De consulent had in het team niets wat niet is afgerond: er is niets overgedragen',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnTeams), [OVERDRAGEN]: ok(nietsOvergedragen) },
      handeling: draagOver(),
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Er is niets overgedragen/),
    },
    {
      naam: 'zonder-reden',
      beschrijving:
        'Bevestigd zonder reden: het scherm toetst niets zelf, de API weigert (422) en dat staat bij het veld',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnTeams), [OVERDRAGEN]: ongeldig('reden ontbreekt') },
      handeling: draagOver({}),
      klaar: (pagina) => formulier(pagina).getByText('Kies een reden.', { exact: true }),
    },
    {
      naam: 'naar-dezelfde-consulent',
      beschrijving: 'Van en naar dezelfde consulent: de API weigert (422), de fout bij Naar consulent',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnTeams), [OVERDRAGEN]: ongeldig('nieuwe consulent is dezelfde als de vorige') },
      handeling: draagOver({ naar: 'C-15', reden: 'afwezig' }),
      klaar: (pagina) =>
        formulier(pagina).getByText('Het werk kan niet naar dezelfde consulent. Kies een andere.', { exact: true }),
    },
    {
      naam: 'zonder-team',
      beschrijving: 'Bevestigd zonder team: zonder team is er geen adres om de API te vragen; de fout bij het team',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnTeams) },
      handeling: bevestig,
      klaar: (pagina) => formulier(pagina).getByText('Kies een team.', { exact: true }),
    },
    {
      naam: 'geweigerd',
      beschrijving:
        'Geweigerd op toegang (404): geen teamleider meer van het team, of de consulent zit er niet meer in',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnTeams), [OVERDRAGEN]: { status: 404 } },
      handeling: draagOver(),
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Overdragen is geweigerd/),
    },
    {
      naam: 'even-bezet',
      beschrijving: 'Het team is even bezet (503): niets overgedragen, met wanneer opnieuw',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnTeams), [OVERDRAGEN]: { status: 503, headers: { 'Retry-After': '2' } } },
      handeling: draagOver(),
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Het team is even bezet/),
    },
    {
      naam: 'niet-zeker',
      beschrijving: 'Geen duidelijk antwoord (502): niet zeker; eerst in de teamwerkvoorraad kijken',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnTeams), [OVERDRAGEN]: { status: 502 } },
      handeling: draagOver(),
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Het is niet zeker/),
    },
    {
      naam: 'geen-team',
      beschrijving: 'Van geen team teamleider: geen formulier',
      adres: ADRES,
      bff: { [TEAMS]: ok({ teams: [] }) },
      klaar: (pagina) => pagina.getByText(/^Je bent van geen team teamleider/),
    },
    {
      naam: 'teams-niet-opgehaald',
      beschrijving: 'De eigen teams zijn niet op te halen: geen formulier',
      adres: ADRES,
      bff: { [TEAMS]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/konden niet worden opgehaald/),
    },
  ],
};
