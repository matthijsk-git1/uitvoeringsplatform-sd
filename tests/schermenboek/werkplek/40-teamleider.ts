import { consulent, teamleider, zonderRol } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { nietGevonden, PEILDATUM, type Scherm } from '../scherm.ts';

// Een teamleider, een consulent en een medewerker zonder rol op een adres dat niet bij hun rol hoort. De
// teamwerkvoorraad, het startscherm van een teamleider, staat in `45-teamwerkvoorraad.ts`. De zaak hangt niet aan
// een rol: opent de teamleider een melding, dan beslist de API (404 met een auditregel), en staat de doelbalk er
// wel.
export const scherm: Scherm = {
  titel: 'Teamleider en zonder rol',
  wie: teamleider,
  toestanden: [
    {
      naam: 'zaak-niet-gevonden',
      beschrijving: 'Een teamleider opent een melding: de API geeft 404',
      adres: `/meldingen/M-1?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/meldingen/M-1': nietGevonden },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
    {
      naam: 'zonder-rol',
      beschrijving: 'Ingelogd zonder rol voor de werkplek',
      wie: zonderRol,
      adres: `/?peildatum=${PEILDATUM}`,
      klaar: (pagina) => pagina.getByText('Voor jouw account is er nog geen werkvoorraad in deze werkplek.'),
    },
    {
      naam: 'consulent-op-teamwerkvoorraad',
      beschrijving: 'Een consulent opent de teamwerkvoorraad: een zin, geen verzoek naar de API',
      wie: consulent,
      adres: `/team?peildatum=${PEILDATUM}`,
      klaar: (pagina) => pagina.getByText('Dit scherm is er niet voor jouw rol.'),
    },
  ],
};
