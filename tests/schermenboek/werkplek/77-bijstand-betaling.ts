import {
  buitenHetSysteem,
  rekeningnummerOnbekend,
  teruggeboekt,
  vervangen,
  vrijgegeven,
} from '../../../apps/werkplek/src/voorbeelden/bijstandsrekening.ts';
import { inkomensconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// De betaling bij een aanvraag voor bijzondere bijstand, voor de consulent (R-069 van inkomen; V-I23, V-I27, V-I29). De voorbeelden zijn die van de
// componenttests (`apps/werkplek/src/Bijstandbetaling.test.tsx`).

const BETALING = 'GET /api/inkomen/aanvragen/IA-1/betaling';
const ADRES = '/bijstand/aanvragen/IA-1/betaling';

export const scherm: Scherm = {
  titel: 'Betaling bij een aanvraag',
  wie: inkomensconsulent,
  toestanden: [
    {
      naam: 'eerste-rekeningnummer',
      beschrijving: 'Een aanvraag op papier noemde geen rekeningnummer: de consulent legt het eerste vast (R-097)',
      adres: ADRES,
      bff: { [BETALING]: ok(rekeningnummerOnbekend) },
      klaar: (pagina) => pagina.getByLabel('Rekeningnummer (IBAN)'),
    },
    {
      naam: 'vrijgegeven',
      beschrijving: 'De betaling is vrijgegeven; een ander rekeningnummer laat dat vervallen',
      adres: ADRES,
      bff: { [BETALING]: ok(vrijgegeven) },
      klaar: (pagina) => pagina.getByRole('form', { name: 'Ander rekeningnummer' }),
    },
    {
      naam: 'teruggeboekt',
      beschrijving: 'Het geld kwam terug, en het ingevulde rekeningnummer klopt niet',
      adres: ADRES,
      bff: {
        [BETALING]: ok(teruggeboekt),
        'POST /api/inkomen/aanvragen/IA-1/vervangende-betaling': {
          status: 422,
          lichaam: { message: 'Geweigerd', statusCode: 422, reden: 'rekeningnummer klopt niet' },
        },
      },
      async handeling(pagina) {
        await pagina.getByLabel('Rekeningnummer (IBAN)').fill('NL21 INGB 0001 2345 67');
        await pagina.getByRole('button', { name: 'Nieuwe betaling klaarzetten' }).click();
      },
      klaar: (pagina) => pagina.getByText(/Dit rekeningnummer klopt niet/),
    },
    {
      naam: 'vervangen',
      beschrijving: 'Er staat een nieuwe betaling klaar',
      adres: ADRES,
      bff: {
        [BETALING]: ok(teruggeboekt),
        'POST /api/inkomen/aanvragen/IA-1/vervangende-betaling': ok(vervangen),
      },
      async handeling(pagina) {
        await pagina.getByLabel('Rekeningnummer (IBAN)').fill('NL20 INGB 0001 2345 67');
        await pagina.getByRole('button', { name: 'Nieuwe betaling klaarzetten' }).click();
      },
      klaar: (pagina) => pagina.getByText(/^Er staat een nieuwe betaling klaar/),
    },
    {
      naam: 'buiten-het-systeem',
      beschrijving: 'De gemeente betaalde op een andere manier: wanneer en hoe',
      adres: ADRES,
      bff: { [BETALING]: ok(buitenHetSysteem) },
      klaar: (pagina) => pagina.getByText(/met een spoedbetaling/),
    },
  ],
};
