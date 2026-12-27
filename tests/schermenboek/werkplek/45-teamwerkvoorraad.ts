import type { Page } from 'playwright';
import { naarDaan } from '../../../apps/werkplek/src/voorbeelden/herverdelen.ts';
import { consulentEnTeamleider, teamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { mijnTeams, teamsEchteLengte } from '../../../apps/werkplek/src/voorbeelden/mijn-teams.ts';
import {
  legeTeamwerkvoorraad,
  metEmailsignaal,
  metOpenTaak,
  metVeelEmailsignalen,
  teamwerkvoorraad,
  tweePaginasEchteLengte,
} from '../../../apps/werkplek/src/voorbeelden/teamwerkvoorraad.ts';
import { werkvoorraadMetAlleTermijnstatussen } from '../../../apps/werkplek/src/voorbeelden/werkvoorraad.ts';
import { type Antwoord, ok, PEILDATUM, type Scherm } from '../scherm.ts';

// De teamwerkvoorraad van de teamleider (T1): de meldingen van de eigen teams met termijn, status, team en aan wie
// ze zijn toegewezen, op naam uit de eigen teams (T2, beslispunt C); geen inhoud en geen link naar een melding (T4).
// Met alleen de rol teamleider is dit het startscherm (keuze 5); wie ook consulent is, wisselt in de kop.
// Toewijzen en herverdelen (T2): het formulier onder de regel, de weigeringen van de API bij het veld (beslispunt
// D), herverdeeld, en geweigerd op toegang. De voorbeelden zijn die van de componenttests.

const LIJST = 'GET /api/teamwerkvoorraad';
const TEAMS = 'GET /api/mijn-teams';
const TOEWIJZEN = 'POST /api/meldingen/M-3/herverdelen';
const NAAR_TEAM = `POST /api/meldingen/${naarDaan.melding}/ander-team`;
const HERVERDELEN = `POST /api/meldingen/${naarDaan.melding}/herverdelen`;
/** Het zaaknummer van die melding: dat staat op het scherm. */
const NUMMER = '2026-000002';

/** De lijst; na het herverdelen staat melding 2026-000002 bij Daan. */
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

/** De lijst; na het overdragen ligt melding 2026-000002 bij een ander team en staat ze hier niet meer. */
const lijstNaOverdragen = (eerder: readonly string[]): Antwoord =>
  ok(
    eerder.includes(NAAR_TEAM)
      ? { ...teamwerkvoorraad, meldingen: teamwerkvoorraad.meldingen.filter((m) => m.id !== naarDaan.melding) }
      : teamwerkvoorraad,
  );

const formulier = (pagina: Page) => pagina.getByRole('form', { name: `Melding ${NUMMER} herverdelen` });

/** Opent het formulier van 2026-000002 en kiest Daan, met deze reden (of geen). */
async function herverdeelNaarDaan(pagina: Page, reden?: string): Promise<void> {
  await pagina.getByRole('button', { name: `Herverdelen melding ${NUMMER}` }).click();
  await formulier(pagina).getByRole('combobox', { name: 'Consulent' }).selectOption(naarDaan.consulent);
  if (reden) await formulier(pagina).getByRole('combobox', { name: 'Reden' }).selectOption(reden);
}

/** Opent het formulier van 2026-000002 en kiest Team Oost in plaats van een consulent. */
async function kiesTeamOost(pagina: Page): Promise<void> {
  await pagina.getByRole('button', { name: `Herverdelen melding ${NUMMER}` }).click();
  await formulier(pagina).getByRole('radio', { name: 'Naar een ander team' }).check();
  await formulier(pagina).getByRole('combobox', { name: 'Team' }).selectOption('oost');
  await formulier(pagina).getByRole('combobox', { name: 'Reden' }).selectOption('hoort bij een ander team');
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
      klaar: (pagina) => pagina.getByRole('button', { name: 'Herverdelen melding 2026-000001' }),
    },
    {
      naam: 'echte-lengte',
      beschrijving:
        'Een nummer en een teamnaam van echte lengte, en bladeren: Vorige kan nog niet en oogt lichter dan Volgende',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(tweePaginasEchteLengte), [TEAMS]: ok(teamsEchteLengte) },
      klaar: (pagina) => pagina.getByText(/^1 tot en met 15 van/),
    },
    {
      naam: 'met-uitleg',
      beschrijving: 'De datum van de melding en de uitleg bij alle termijnen, met één knop aangezet',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(teamwerkvoorraad), [TEAMS]: ok(mijnTeams) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Toon uitleg bij de termijnen' }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Verberg uitleg bij de termijnen' }),
    },
    {
      naam: 'email-niet-verstuurd',
      beschrijving:
        'Bij twee meldingen is de e-mail na 48 uur nog niet weg: het signaal boven de lijst, met alleen de nummers',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(metEmailsignaal), [TEAMS]: ok(mijnTeams) },
      klaar: (pagina) => pagina.getByText('Bij 2 meldingen is de e-mail na 48 uur nog niet verstuurd.'),
    },
    {
      naam: 'veel-email-niet-verstuurd',
      beschrijving: 'Een storing bij het versturen: twaalf meldingen, de nummers uitgeklapt',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(metVeelEmailsignalen), [TEAMS]: ok(teamsEchteLengte) },
      handeling: (pagina) => pagina.getByText('Toon de 12 meldingen').click(),
      klaar: (pagina) => pagina.getByText('Bij 12 meldingen is de e-mail na 48 uur nog niet verstuurd.'),
    },
    {
      naam: 'vandaag-te-verdelen',
      beschrijving: 'De nog niet toegewezen melding van Team Zuid waarvan de termijn vandaag afloopt',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(teamwerkvoorraad), [TEAMS]: ok(mijnTeams) },
      handeling: async (pagina) => {
        await pagina.getByRole('combobox', { name: 'Team' }).selectOption('zuid');
        await pagina.getByRole('combobox', { name: 'Termijn' }).selectOption('vandaag');
        await pagina.getByRole('combobox', { name: 'Consulent' }).selectOption('niemand');
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Toewijzen melding 2026-000004' }),
    },
    {
      naam: 'open-taak',
      beschrijving: 'Afgeronde melding met een open taak zonder lopende termijn',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(metOpenTaak), [TEAMS]: ok(mijnTeams) },
      handeling: async (pagina) => {
        await pagina.getByRole('combobox', { name: 'Termijn' }).selectOption('afgerond');
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Herverdelen melding 2026-000010' }),
    },
    {
      naam: 'herverdelen-formulier',
      beschrijving:
        'Herverdelen: onder de regel de consulenten van het team van die melding op naam, de reden en de toelichting',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(teamwerkvoorraad), [TEAMS]: ok(mijnTeams) },
      handeling: (pagina) => pagina.getByRole('button', { name: `Herverdelen melding ${NUMMER}` }).click(),
      klaar: (pagina) => formulier(pagina),
    },
    {
      naam: 'toewijzen-formulier',
      beschrijving: 'Toewijzen: de melding heeft nog geen consulent, dus er is geen reden te kiezen',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(teamwerkvoorraad), [TEAMS]: ok(mijnTeams) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Toewijzen melding 2026-000003' }).click(),
      klaar: (pagina) => pagina.getByRole('form', { name: 'Melding 2026-000003 toewijzen' }),
    },
    {
      naam: 'ander-team-formulier',
      beschrijving: 'De melding naar een ander team: de teams met een teamleider, en de redenen die daarbij horen',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(teamwerkvoorraad), [TEAMS]: ok(mijnTeams) },
      handeling: kiesTeamOost,
      klaar: (pagina) => formulier(pagina).getByText(/^Team Noord kan daarna niet meer bij de melding/),
    },
    {
      naam: 'naar-ander-team',
      beschrijving: 'De melding ligt bij Team Oost: de bevestiging, en de melding staat niet meer in de lijst',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: {
        [LIJST]: lijstNaOverdragen,
        [TEAMS]: ok(mijnTeams),
        [NAAR_TEAM]: ok({ melding: naarDaan.melding, team: 'oost' }),
      },
      handeling: async (pagina) => {
        await kiesTeamOost(pagina);
        await bevestig(pagina);
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/ligt nu bij Team Oost/),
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
      klaar: (pagina) =>
        pagina.getByRole('status').getByText('Melding 2026-000002 is toegewezen aan Daan Synthetisch.'),
    },
    {
      naam: 'collega-eerder',
      beschrijving:
        'Na een gelijktijdige toewijzing valt de melding buiten de selectie. De teamleider kan naar de actuele regel springen.',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: {
        [LIJST]: (eerder) =>
          ok(
            eerder.includes(TOEWIJZEN)
              ? {
                  ...teamwerkvoorraad,
                  meldingen: teamwerkvoorraad.meldingen.map((m) =>
                    m.id === 'M-3' ? { ...m, toegewezenAan: 'C-15' } : m,
                  ),
                }
              : teamwerkvoorraad,
          ),
        [TEAMS]: ok(mijnTeams),
        [TOEWIJZEN]: {
          status: 409,
          lichaam: {
            message: 'De melding is intussen aan een ander toegewezen',
            error: 'Conflict',
            statusCode: 409,
            reden: 'toewijzing veranderd',
          },
        },
      },
      handeling: async (pagina) => {
        await pagina.getByRole('combobox', { name: 'Consulent' }).selectOption('niemand');
        await pagina.getByRole('button', { name: 'Toewijzen melding 2026-000003' }).click();
        const form = pagina.getByRole('form', { name: 'Melding 2026-000003 toewijzen' });
        await form.getByRole('combobox', { name: 'Consulent' }).selectOption('C-20');
        await form.getByRole('button', { name: 'Bevestigen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Toon 2026-000003 in de lijst' }),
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
