import type { Page } from 'playwright';
import { naarDaan } from '../../../apps/werkplek/src/voorbeelden/herverdelen.ts';
import { consulentEnTeamleider, teamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { mijnTeams } from '../../../apps/werkplek/src/voorbeelden/mijn-teams.ts';
import { legeTeamwerkvoorraad, teamwerkvoorraad } from '../../../apps/werkplek/src/voorbeelden/teamwerkvoorraad.ts';
import { werkvoorraadMetAlleTermijnstatussen } from '../../../apps/werkplek/src/voorbeelden/werkvoorraad.ts';
import { type Antwoord, ok, PEILDATUM, type Scherm } from '../scherm.ts';

// De teamwerkvoorraad van de teamleider (T1): de meldingen van de eigen teams met termijn, status, team en aan wie
// ze zijn toegewezen, op naam uit de eigen teams (T2, beslispunt C); geen inhoud en geen link naar een melding (T4).
// Met alleen de rol teamleider is dit het startscherm (keuze 5); wie ook consulent is, wisselt in de kop.
// Toewijzen en herverdelen (T2): het formulier onder de regel, de weigeringen van de API bij het veld (beslispunt
// D), herverdeeld, en geweigerd op toegang. De voorbeelden zijn die van de componenttests.

const LIJST = 'GET /api/teamwerkvoorraad';
const TEAMS = 'GET /api/mijn-teams';
const HERVERDELEN = `POST /api/meldingen/${naarDaan.melding}/herverdelen`;

/** De lijst; na het herverdelen staat melding M-2 bij Daan. */
const lijstNaHerverdelen = (eerder: readonly string[]): Antwoord =>
  ok(
    eerder.includes(HERVERDELEN)
      ? {
          ...teamwerkvoorraad,
          meldingen: teamwerkvoorraad.meldingen.map((m) =>
            m.id === naarDaan.melding ? { ...m, toegewezenAan: naarDaan.consulent } : m,
          ),
        }
      : teamwerkvoorraad,
  );

/** Een 422 zoals de API hem geeft: de zin en de fout als reden (ADR-0028, aanvulling 2026-12-04). */
const ongeldig = (fout: string): Antwoord => ({
  status: 422,
  lichaam: { message: `Ongeldige invoer: ${fout}`, error: 'Unprocessable Entity', statusCode: 422, reden: fout },
});

const formulier = (pagina: Page) => pagina.getByRole('form', { name: `Melding ${naarDaan.melding} herverdelen` });

/** Opent het formulier van M-2 en kiest Daan, met deze reden (of geen). */
async function herverdeelNaarDaan(pagina: Page, reden?: string): Promise<void> {
  await pagina.getByRole('button', { name: `Herverdelen melding ${naarDaan.melding}` }).click();
  await formulier(pagina).getByRole('combobox', { name: 'Consulent' }).selectOption(naarDaan.consulent);
  if (reden) await formulier(pagina).getByRole('combobox', { name: 'Reden' }).selectOption(reden);
}

const bevestig = (pagina: Page) => formulier(pagina).getByRole('button', { name: 'Bevestigen' }).click();

export const scherm: Scherm = {
  titel: 'Teamwerkvoorraad',
  wie: teamleider,
  toestanden: [
    {
      naam: 'vol',
      beschrijving:
        'Startscherm van een teamleider: vier meldingen van twee teams, twee toegewezen en twee niet, met de namen ' +
        'uit de eigen teams en per regel toewijzen of herverdelen',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(teamwerkvoorraad), [TEAMS]: ok(mijnTeams) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Herverdelen melding M-1' }),
    },
    {
      naam: 'herverdelen-formulier',
      beschrijving:
        'Herverdelen: onder de regel de consulenten van het team van die melding op naam, de reden en de toelichting',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(teamwerkvoorraad), [TEAMS]: ok(mijnTeams) },
      handeling: (pagina) => pagina.getByRole('button', { name: `Herverdelen melding ${naarDaan.melding}` }).click(),
      klaar: (pagina) => formulier(pagina),
    },
    {
      naam: 'herverdelen-zonder-reden',
      beschrijving:
        'Bevestigd zonder reden: het scherm toetst niets zelf, de API weigert (422) en dat staat bij het veld',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(teamwerkvoorraad), [TEAMS]: ok(mijnTeams), [HERVERDELEN]: ongeldig('reden ontbreekt') },
      handeling: async (pagina) => {
        await herverdeelNaarDaan(pagina);
        await bevestig(pagina);
      },
      klaar: (pagina) => formulier(pagina).getByText('Kies een reden.', { exact: true }),
    },
    {
      naam: 'herverdelen-anders-zonder-toelichting',
      beschrijving: 'De reden Anders zonder toelichting: de fout van de API bij de toelichting',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(teamwerkvoorraad), [TEAMS]: ok(mijnTeams), [HERVERDELEN]: ongeldig('toelichting ontbreekt') },
      handeling: async (pagina) => {
        await herverdeelNaarDaan(pagina, 'anders');
        await bevestig(pagina);
      },
      klaar: (pagina) => formulier(pagina).getByText('Bij de reden Anders is een toelichting nodig.', { exact: true }),
    },
    {
      naam: 'herverdeeld',
      beschrijving: 'Herverdeeld: de lijst opnieuw opgehaald, en het scherm zegt naar wie de melding ging',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: lijstNaHerverdelen, [TEAMS]: ok(mijnTeams), [HERVERDELEN]: ok(naarDaan) },
      handeling: async (pagina) => {
        await herverdeelNaarDaan(pagina, 'te hoge belasting');
        await bevestig(pagina);
      },
      klaar: (pagina) => pagina.getByRole('status').getByText('Melding M-2 is toegewezen aan Daan Synthetisch.'),
    },
    {
      naam: 'herverdelen-geweigerd',
      beschrijving: 'Geweigerd op toegang (404): de melding ligt niet meer bij jouw team, of de consulent niet',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(teamwerkvoorraad), [TEAMS]: ok(mijnTeams), [HERVERDELEN]: { status: 404 } },
      handeling: async (pagina) => {
        await herverdeelNaarDaan(pagina, 'afwezig');
        await bevestig(pagina);
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/is geweigerd/),
    },
    {
      naam: 'herverdelen-even-bezet',
      beschrijving: 'Herverdelen terwijl de melding even bezet is (503): niet herverdeeld, met wanneer opnieuw',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: {
        [LIJST]: ok(teamwerkvoorraad),
        [TEAMS]: ok(mijnTeams),
        [HERVERDELEN]: { status: 503, headers: { 'Retry-After': '2' } },
      },
      handeling: async (pagina) => {
        await herverdeelNaarDaan(pagina, 'afwezig');
        await bevestig(pagina);
      },
      klaar: (pagina) => formulier(pagina).getByText(/^De melding is even bezet/),
    },
    {
      naam: 'teams-niet-opgehaald',
      beschrijving: 'De eigen teams zijn niet op te halen: de lijst zonder namen, en zonder toewijzen of herverdelen',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(teamwerkvoorraad), [TEAMS]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/konden niet worden opgehaald/),
    },
    {
      naam: 'leeg',
      beschrijving: 'Geen meldingen bij jouw teams, of geen team (T6)',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(legeTeamwerkvoorraad), [TEAMS]: ok(mijnTeams) },
      klaar: (pagina) => pagina.getByText('Er liggen geen meldingen bij jouw teams.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De API is niet bereikbaar',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: { status: 500 }, [TEAMS]: ok(mijnTeams) },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
    {
      naam: 'beide-rollen',
      beschrijving: 'Consulent en teamleider op de teamwerkvoorraad: beide lijsten in de kop',
      wie: consulentEnTeamleider,
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(teamwerkvoorraad), [TEAMS]: ok(mijnTeams) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Teamwerkvoorraad/ }),
    },
    {
      naam: 'beide-rollen-startscherm',
      beschrijving: 'Consulent en teamleider op het startscherm: de eigen werkvoorraad',
      wie: consulentEnTeamleider,
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/werkvoorraad': ok(werkvoorraadMetAlleTermijnstatussen) },
      klaar: (pagina) => pagina.getByRole('table', { name: /Werkvoorraad/ }),
    },
  ],
};
