import { ok, type Scherm } from '../scherm.ts';
import { berichten, inwoner, kennisgeving } from './voorbeelden.ts';

// De berichten van de gemeente (R-021) en de e-mail als er een bericht klaarstaat (Awb 2:10, ADR-0031).
export const scherm: Scherm = {
  titel: 'Berichten',
  wie: inwoner,
  toestanden: [
    {
      naam: 'een-bericht',
      beschrijving: 'Eén bericht, met een e-mailadres voor de kennisgeving',
      adres: '/berichten',
      bff: {
        'GET /api/portaal/berichten': ok(berichten),
        'GET /api/portaal/kennisgeving': ok(kennisgeving),
      },
      klaar: (pagina) => pagina.getByLabel('Uw e-mailadres'),
    },
  ],
};
