import { ok, type Scherm } from '../scherm.ts';
import { documenten, inwoner, zaak } from './voorbeelden.ts';

// Eén eigen melding: termijn, hulpvraag, aanvraag (R-016), het verslag, het persoonlijk plan (R-020) en wat de
// consulent deelde (R-018).
export const scherm: Scherm = {
  titel: 'Eén eigen melding',
  wie: inwoner,
  toestanden: [
    {
      naam: 'met-verslag-en-document',
      beschrijving: 'Met een verstrekt verslag en een gedeeld document',
      adres: `/meldingen/${zaak.id}`,
      bff: {
        [`GET /api/portaal/meldingen/${zaak.id}`]: ok(zaak),
        [`GET /api/portaal/meldingen/${zaak.id}/documenten`]: ok(documenten),
      },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Offerte: traplift' }),
    },
  ],
};
