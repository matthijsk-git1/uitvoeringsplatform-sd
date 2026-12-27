import { kees } from '../../../apps/portaal/src/voorbeelden/eigen-gegevens.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { ingediend } from '../../../apps/portaal/src/voorbeelden/ingediend.ts';
import { kennisgeving } from '../../../apps/portaal/src/voorbeelden/kennisgeving.ts';
import { ok, type Scherm } from '../scherm.ts';

// De ontvangstbevestiging na het melden (R-008): de inwoner doorloopt de drie stappen en verstuurt.
export const scherm: Scherm = {
  titel: 'Ontvangstbevestiging',
  wie: inwoner,
  toestanden: [
    {
      naam: 'ontvangen',
      beschrijving: 'Na het versturen van een melding',
      adres: '/melden',
      bff: {
        'GET /api/portaal/mijn-gegevens': ok(kees),
        'GET /api/portaal/kennisgeving': ok(kennisgeving),
        'POST /api/portaal/meldingen': { status: 201, lichaam: ingediend },
      },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Volgende stap' }).click();
        await pagina
          .getByRole('textbox', { name: 'Waar heeft u hulp bij nodig?' })
          .fill('Synthetisch: hulp bij het huishouden');
        await pagina.getByRole('button', { name: 'Volgende stap' }).click();
        await pagina.getByRole('button', { name: 'Melding versturen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('heading', { name: 'Uw melding is ontvangen' }),
    },
  ],
};
