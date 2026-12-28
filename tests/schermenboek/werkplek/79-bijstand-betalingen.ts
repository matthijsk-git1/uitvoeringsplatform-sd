import type { Page } from 'playwright';
import { keesVrijgegeven, miraBetaald, noraVrijgegeven } from '../../../apps/werkplek/src/voorbeelden/betaling.ts';
import {
  betalenStaatStil,
  betalingen,
  geenBetalingen,
} from '../../../apps/werkplek/src/voorbeelden/bijstandsbetalingen.ts';
import { uitkeringsadministrateur } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// De betalingen van bijzondere bijstand die nog niet klaar zijn (R-069 van inkomen, ADR-0049): het startscherm van de uitkeringsadministrateur, die voor de
// hele gemeente werkt. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/Bijstandbetalingen.test.tsx`).

const LIJST = 'GET /api/inkomen/betalingen';
const ADRES = '/bijstand/betalingen';
const handeling = (kenmerk: string, wat: string) => `POST /api/inkomen/betalingen/${kenmerk}/${wat}`;
const klik = (pagina: Page, naam: string | RegExp) => pagina.getByRole('button', { name: naam }).click();
const afhandelen = (pagina: Page) => pagina.getByRole('form', { name: 'Buiten het systeem betaald' });

export const scherm: Scherm = {
  titel: 'Betalingen bijzondere bijstand',
  wie: uitkeringsadministrateur,
  toestanden: [
    {
      naam: 'gevuld',
      beschrijving:
        'Elke stand: vrij te geven, zonder antwoord, geweigerd, teruggeboekt, en een zaak waar deze administrateur zelf aan werkte',
      adres: ADRES,
      bff: { [LIJST]: ok(betalingen) },
      klaar: (pagina) => pagina.getByRole('table'),
    },
    {
      naam: 'vrijgeven',
      beschrijving: 'De bevestiging bij een betaling naar een rekeningnummer waar al iets zonder besluit naartoe ging',
      adres: ADRES,
      bff: { [LIJST]: ok(betalingen) },
      handeling: (pagina) => klik(pagina, /^Vrijgeven: Olga/),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, vrijgeven' }),
    },
    {
      naam: 'samen-vrijgeven',
      beschrijving: 'Meer betalingen tegelijk, met het totaal en de namen',
      adres: ADRES,
      bff: { [LIJST]: ok(betalingen) },
      handeling: (pagina) => klik(pagina, '2 betalingen samen vrijgeven'),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, vrijgeven' }),
    },
    {
      naam: 'vrijgegeven',
      beschrijving: 'Twee betalingen zijn vrijgegeven en wachten op het financiële systeem',
      adres: ADRES,
      bff: {
        [LIJST]: ok(betalingen),
        [handeling(keesVrijgegeven.kenmerk, 'vrijgeven')]: ok(keesVrijgegeven),
        [handeling(noraVrijgegeven.kenmerk, 'vrijgeven')]: ok(noraVrijgegeven),
      },
      async handeling(pagina) {
        await klik(pagina, '2 betalingen samen vrijgeven');
        await klik(pagina, 'Ja, vrijgeven');
      },
      klaar: (pagina) => pagina.getByText(/^2 betalingen vrijgegeven/),
    },
    {
      naam: 'buiten-het-systeem',
      beschrijving: 'Vastleggen dat een geweigerde betaling buiten het systeem is gedaan, zonder toelichting',
      adres: ADRES,
      bff: { [LIJST]: ok(betalingen), [handeling(miraBetaald.kenmerk, 'buiten-het-systeem-betaald')]: ok(miraBetaald) },
      async handeling(pagina) {
        await klik(pagina, /^Buiten het systeem betaald: Mira/);
        await afhandelen(pagina).getByLabel('Dag waarop de gemeente betaalde').fill('2027-03-02');
        await afhandelen(pagina).getByRole('button', { name: 'Vastleggen' }).click();
      },
      klaar: (pagina) => afhandelen(pagina).getByText('Schrijf hoe er is betaald.'),
    },
    {
      naam: 'staat-stil',
      beschrijving: 'Na een herstel uit een back-up: het betalen staat stil',
      adres: ADRES,
      bff: { [LIJST]: ok(betalenStaatStil) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Naar het nagaan' }),
    },
    {
      naam: 'leeg',
      beschrijving: 'Er staat niets open',
      adres: ADRES,
      bff: { [LIJST]: ok(geenBetalingen) },
      klaar: (pagina) => pagina.getByText('Er zijn geen open betalingen.'),
    },
  ],
};
