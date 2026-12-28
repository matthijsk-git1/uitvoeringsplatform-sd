import type { Page } from 'playwright';
import { teamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  beideAkkoord,
  leeg,
  naUitzonderen,
  tweeZaken,
} from '../../../apps/werkplek/src/voorbeelden/vernietigingslijst.ts';
import { ok, type Scherm } from '../scherm.ts';

// De vernietigingslijst (R-035, ADR-0041): de afgeronde zaken van de eigen teams voorbij de bewaartermijn, met alleen
// de vaste velden. De teamleider geeft akkoord of zondert een zaak uit met een reden en een einddatum; de werkplek
// vernietigt niets (R-036). Een oordeel geldt op de dag van vandaag: met een peildatum is de lijst alleen-lezen. De
// voorbeelden zijn die van de componenttests (`apps/werkplek/src/VernietigingslijstScherm.test.tsx`).

const LIJST = 'GET /api/vernietigingslijst';
const AKKOORD = 'POST /api/vernietigingslijst/M-4/akkoord';
const UITZONDEREN = 'POST /api/vernietigingslijst/M-4/uitzonderen';
const ADRES = '/vernietigingslijst';

const tabel = (pagina: Page) => pagina.getByRole('table', { name: /^Vernietigingslijst/ });
const openFormulier = (pagina: Page) =>
  pagina.getByRole('button', { name: 'Uitzonderen: zaak 2026-000004 nog niet vernietigen' }).click();

async function vulIn(pagina: Page): Promise<void> {
  await openFormulier(pagina);
  await pagina.getByRole('textbox', { name: 'Reden' }).fill('Er loopt nog een bezwaar over deze zaak.');
  await pagina.getByLabel('Einddatum').fill('2043-06-30');
}

export const scherm: Scherm = {
  titel: 'Vernietigingslijst',
  wie: teamleider,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Twee zaken voorbij de bewaartermijn, de vroegste eerst: één wacht op controle, één heeft akkoord',
      adres: ADRES,
      bff: { [LIJST]: ok(tweeZaken) },
      klaar: tabel,
    },
    {
      naam: 'akkoord',
      beschrijving: 'Na een akkoord: de bevestiging, en de zaak heeft akkoord; vernietigen doet beheer',
      adres: ADRES,
      bff: {
        [LIJST]: (eerder) => ok(eerder.includes(AKKOORD) ? beideAkkoord : tweeZaken),
        [AKKOORD]: ok(beideAkkoord.zaken[0]),
      },
      handeling: async (pagina) => {
        await pagina.getByRole('button', { name: 'Akkoord op het vernietigen van zaak 2026-000004' }).click();
      },
      klaar: (pagina) =>
        pagina.getByRole('status').getByText(/^Akkoord op het vernietigen van zaak 2026-000004 is vastgelegd/),
    },
    {
      naam: 'uitzonderen',
      beschrijving: 'Het formulier om een zaak uit te zonderen, met de reden en de einddatum',
      adres: ADRES,
      bff: { [LIJST]: ok(tweeZaken) },
      handeling: vulIn,
      klaar: (pagina) => pagina.getByRole('textbox', { name: 'Reden' }),
    },
    {
      naam: 'uitzonderen-leeg',
      beschrijving: 'Uitzonderen zonder reden en zonder einddatum: de fout bij elk veld',
      adres: ADRES,
      bff: { [LIJST]: ok(tweeZaken) },
      handeling: async (pagina) => {
        await openFormulier(pagina);
        await pagina.getByRole('button', { name: 'Zaak uitzonderen' }).click();
      },
      klaar: (pagina) => pagina.getByText('Vul een einddatum in.'),
    },
    {
      naam: 'uitgezonderd',
      beschrijving: 'Na het uitzonderen: de bevestiging met de einddatum, en de zaak staat niet meer op de lijst',
      adres: ADRES,
      bff: {
        [LIJST]: (eerder) => ok(eerder.includes(UITZONDEREN) ? naUitzonderen : tweeZaken),
        [UITZONDEREN]: ok({ zaak: 'M-4', uitgezonderdTotEnMet: '2043-06-30' }),
      },
      handeling: async (pagina) => {
        await vulIn(pagina);
        await pagina.getByRole('button', { name: 'Zaak uitzonderen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Zaak 2026-000004 is uitgezonderd van vernietigen/),
    },
    {
      naam: 'peildatum',
      beschrijving: 'Met een peildatum in het adres: de lijst van die dag, zonder knoppen',
      adres: `${ADRES}?peildatum=${tweeZaken.peildatum}`,
      bff: { [LIJST]: ok(tweeZaken) },
      klaar: tabel,
    },
    {
      naam: 'leeg',
      beschrijving: 'Geen zaak voorbij de bewaartermijn',
      adres: ADRES,
      bff: { [LIJST]: ok(leeg) },
      klaar: (pagina) => pagina.getByText('Er staan geen zaken van jouw teams op de vernietigingslijst.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De lijst kon niet worden opgehaald',
      adres: ADRES,
      bff: { [LIJST]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
