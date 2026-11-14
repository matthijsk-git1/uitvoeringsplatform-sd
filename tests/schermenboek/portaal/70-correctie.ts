import { ok, type Scherm } from '../scherm.ts';
import { correctie, inwoner } from './voorbeelden.ts';

// Eén correctieverzoek met de afhandeling (R-017).
export const scherm: Scherm = {
  titel: 'Correctieverzoek',
  wie: inwoner,
  toestanden: [
    {
      naam: 'niet-overgenomen',
      beschrijving: 'Niet overgenomen, met de uitleg van de consulent',
      adres: `/meldingen/${correctie.melding}/correcties/${correctie.id}`,
      bff: { [`GET /api/portaal/meldingen/${correctie.melding}/verslag/correcties/${correctie.id}`]: ok(correctie) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 2, name: 'Uitleg van de consulent' }),
    },
  ],
};
