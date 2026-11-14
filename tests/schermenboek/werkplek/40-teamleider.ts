import { teamleider, zonderRol } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { nietGevonden, PEILDATUM, type Scherm } from '../scherm.ts';

// Een teamleider die geen consulent is: de werkplek heeft nog geen scherm voor hem, alleen de kop en een zin
// (ADR-0020). T1 maakt hier de teamwerkvoorraad van. De zaak hangt niet aan een rol: opent de teamleider een
// melding, dan beslist de API (404 met een auditregel), en staat de doelbalk er wel.
export const scherm: Scherm = {
  titel: 'Teamleider en zonder rol',
  wie: teamleider,
  toestanden: [
    {
      naam: 'nog-geen-scherm',
      beschrijving: 'Ingelogd als teamleider, zonder rol consulent',
      adres: `/?peildatum=${PEILDATUM}`,
      klaar: (pagina) => pagina.getByText('Voor teamleiders is er nog geen werkvoorraad in deze werkplek.'),
    },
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
  ],
};
