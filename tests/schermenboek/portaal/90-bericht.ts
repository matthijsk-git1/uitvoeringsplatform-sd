import { ontvangstbevestiging, voorkeurOpnieuwInstellen } from '../../../apps/portaal/src/voorbeelden/bericht.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { nietGevonden, ok, type Scherm } from '../scherm.ts';

// Eén bericht (R-021): de ontvangstbevestiging van een melding, of na een herstel het bericht om de keuze voor e-mail
// opnieuw in te stellen (KG9).
const api = (id: string) => `GET /api/portaal/berichten/${id}`;

export const scherm: Scherm = {
  titel: 'Bericht',
  wie: inwoner,
  toestanden: [
    {
      naam: 'ontvangstbevestiging',
      beschrijving: 'De ontvangstbevestiging als bericht',
      adres: `/berichten/${ontvangstbevestiging.id}`,
      bff: { [api(ontvangstbevestiging.id)]: ok(ontvangstbevestiging) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Uw melding is ontvangen' }),
    },
    {
      naam: 'voorkeur-opnieuw-instellen',
      beschrijving: 'Na een herstel uit een back-up: stel uw keuze voor e-mail opnieuw in',
      adres: `/berichten/${voorkeurOpnieuwInstellen.id}`,
      bff: { [api(voorkeurOpnieuwInstellen.id)]: ok(voorkeurOpnieuwInstellen) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Naar uw keuze voor e-mail' }),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet gevonden, of niet van u (404)',
      adres: '/berichten/B-9',
      bff: { [api('B-9')]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Bericht niet gevonden' }),
    },
    {
      naam: 'fout',
      beschrijving: 'Het bericht kon niet worden opgehaald',
      adres: `/berichten/${ontvangstbevestiging.id}`,
      bff: { [api(ontvangstbevestiging.id)]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Het bericht kon niet worden opgehaald/),
    },
  ],
};
