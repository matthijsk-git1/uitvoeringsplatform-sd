import { ok, type Scherm } from '../scherm.ts';
import { inwoner, verslag } from './voorbeelden.ts';

// Het verslag van het onderzoek (R-014), met reageren (R-015) en correctie vragen (R-017).
const adres = `/meldingen/${verslag.melding}/verslag`;
const lezen = `GET /api/portaal/meldingen/${verslag.melding}/verslag`;

export const scherm: Scherm = {
  titel: 'Verslag',
  wie: inwoner,
  toestanden: [
    {
      naam: 'verstrekt',
      beschrijving: 'Het verstrekte verslag, met een correctieverzoek',
      adres,
      bff: { [lezen]: ok(verslag) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Verslag van het onderzoek' }),
    },
    {
      naam: 'correctie-gevraagd',
      beschrijving: 'Een correctie gevraagd: het nieuwe verzoek staat open in de lijst',
      adres,
      bff: {
        [lezen]: ok(verslag),
        [`POST /api/portaal/meldingen/${verslag.melding}/verslag/correcties`]: {
          status: 201,
          lichaam: { correctieverzoek: 'CV-2', versie: 1, ingediendOp: '2026-10-29T09:30:00.000Z', status: 'open' },
        },
      },
      async handeling(pagina) {
        await pagina
          .getByRole('textbox', { name: 'Wat moet er anders in het verslag?' })
          .fill('Synthetisch: bij onderwerp a staat niet wat ik zei.');
        await pagina.getByRole('button', { name: 'Correctie vragen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText('Uw correctieverzoek is verstuurd.'),
    },
  ],
};
