import { teamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { PEILDATUM, type Scherm } from '../scherm.ts';

// Een teamleider die geen consulent is: de werkplek heeft nog geen scherm voor hem, alleen de kop en een zin
// (ADR-0020). T1 maakt hier de teamwerkvoorraad van.
export const scherm: Scherm = {
  titel: 'Teamleider',
  wie: teamleider,
  toestanden: [
    {
      naam: 'nog-geen-scherm',
      beschrijving: 'Ingelogd als teamleider, zonder rol consulent',
      adres: `/?peildatum=${PEILDATUM}`,
      klaar: (pagina) => pagina.getByText('Voor teamleiders is er nog geen werkvoorraad in deze werkplek.'),
    },
  ],
};
