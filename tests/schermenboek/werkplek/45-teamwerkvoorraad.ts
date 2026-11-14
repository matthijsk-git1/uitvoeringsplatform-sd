import { consulentEnTeamleider, teamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { legeTeamwerkvoorraad, teamwerkvoorraad } from '../../../apps/werkplek/src/voorbeelden/teamwerkvoorraad.ts';
import { werkvoorraadMetAlleTermijnstatussen } from '../../../apps/werkplek/src/voorbeelden/werkvoorraad.ts';
import { ok, PEILDATUM, type Scherm } from '../scherm.ts';

// De teamwerkvoorraad van de teamleider (T1): de meldingen van de eigen teams met termijn, status, team en of ze
// zijn toegewezen; geen inhoud en geen link naar een melding (T4). Met alleen de rol teamleider is dit het
// startscherm (keuze 5); wie ook consulent is, wisselt in de kop. De voorbeelden zijn die van de componenttests.
export const scherm: Scherm = {
  titel: 'Teamwerkvoorraad',
  wie: teamleider,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Startscherm van een teamleider: vier meldingen van twee teams, twee toegewezen en twee niet',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/teamwerkvoorraad': ok(teamwerkvoorraad) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Teamwerkvoorraad/ }),
    },
    {
      naam: 'leeg',
      beschrijving: 'Geen meldingen bij jouw teams, of geen team (T6)',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/teamwerkvoorraad': ok(legeTeamwerkvoorraad) },
      klaar: (pagina) => pagina.getByText('Er liggen geen meldingen bij jouw teams.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De API is niet bereikbaar',
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/teamwerkvoorraad': { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
    {
      naam: 'beide-rollen',
      beschrijving: 'Consulent en teamleider op de teamwerkvoorraad: beide lijsten in de kop',
      wie: consulentEnTeamleider,
      adres: `/team?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/teamwerkvoorraad': ok(teamwerkvoorraad) },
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
