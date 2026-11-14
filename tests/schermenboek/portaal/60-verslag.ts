import { ok, type Scherm } from '../scherm.ts';
import { inwoner, verslag } from './voorbeelden.ts';

// Het verslag van het onderzoek (R-014), met reageren (R-015) en correctie vragen (R-017).
export const scherm: Scherm = {
  titel: 'Verslag',
  wie: inwoner,
  toestanden: [
    {
      naam: 'verstrekt',
      beschrijving: 'Het verstrekte verslag, met een correctieverzoek',
      adres: `/meldingen/${verslag.melding}/verslag`,
      bff: { [`GET /api/portaal/meldingen/${verslag.melding}/verslag`]: ok(verslag) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Verslag van het onderzoek' }),
    },
  ],
};
