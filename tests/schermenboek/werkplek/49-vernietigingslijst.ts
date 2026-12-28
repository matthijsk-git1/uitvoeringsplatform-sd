import type { Page } from 'playwright';
import { teamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  geenUitgezonderd,
  naUitzonderenVanM4,
  tweeUitgezonderd,
} from '../../../apps/werkplek/src/voorbeelden/uitgezonderdezaken.ts';
import {
  beideAkkoord,
  leeg,
  naUitzonderen,
  tweeZaken,
} from '../../../apps/werkplek/src/voorbeelden/vernietigingslijst.ts';
import { ok, type Scherm } from '../scherm.ts';

// De vernietigingslijst (R-035, ADR-0041): de afgeronde zaken van de eigen teams voorbij de bewaartermijn, met alleen
// de vaste velden. De teamleider geeft akkoord of zondert een zaak uit met een reden en een einddatum, en ziet
// eronder wat is uitgezonderd (GC-267 en GC-268); de werkplek vernietigt niets (R-036). Een oordeel geldt op de dag van vandaag: met een peildatum is de lijst alleen-lezen. De
// voorbeelden zijn die van de componenttests (`apps/werkplek/src/VernietigingslijstScherm.test.tsx`).

const LIJST = 'GET /api/vernietigingslijst';
const UITGEZONDERD = 'GET /api/vernietigingslijst/uitgezonderd';
const AKKOORD = 'POST /api/vernietigingslijst/M-4/akkoord';
const UITZONDEREN = 'POST /api/vernietigingslijst/M-4/uitzonderen';
const ADRES = '/vernietigingslijst';

const overzicht = (pagina: Page) => pagina.getByRole('table', { name: /^Uitgezonderd van vernietigen/ });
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
      beschrijving:
        'Twee zaken voorbij de bewaartermijn, de vroegste eerst: één wacht op controle, één heeft akkoord. Eronder de zaken die zijn uitgezonderd, met tot wanneer, waarom en wie',
      adres: ADRES,
      bff: { [LIJST]: ok(tweeZaken), [UITGEZONDERD]: ok(tweeUitgezonderd) },
      klaar: overzicht,
    },
    {
      naam: 'akkoord',
      beschrijving: 'Na een akkoord: de bevestiging, en de zaak heeft akkoord; vernietigen doet beheer',
      adres: ADRES,
      bff: {
        [LIJST]: (eerder) => ok(eerder.includes(AKKOORD) ? beideAkkoord : tweeZaken),
        [UITGEZONDERD]: ok(geenUitgezonderd),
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
      bff: { [LIJST]: ok(tweeZaken), [UITGEZONDERD]: ok(geenUitgezonderd) },
      handeling: vulIn,
      klaar: (pagina) => pagina.getByRole('textbox', { name: 'Reden' }),
    },
    {
      naam: 'uitzonderen-leeg',
      beschrijving: 'Uitzonderen zonder reden en zonder einddatum: de fout bij elk veld',
      adres: ADRES,
      bff: { [LIJST]: ok(tweeZaken), [UITGEZONDERD]: ok(geenUitgezonderd) },
      handeling: async (pagina) => {
        await openFormulier(pagina);
        await pagina.getByRole('button', { name: 'Zaak uitzonderen' }).click();
      },
      klaar: (pagina) => pagina.getByText('Vul een einddatum in.'),
    },
    {
      naam: 'uitgezonderd',
      beschrijving:
        'Na het uitzonderen: de bevestiging met de einddatum, en de zaak staat niet meer op de lijst maar in het overzicht eronder',
      adres: ADRES,
      bff: {
        [LIJST]: (eerder) => ok(eerder.includes(UITZONDEREN) ? naUitzonderen : tweeZaken),
        [UITGEZONDERD]: (eerder) => ok(eerder.includes(UITZONDEREN) ? naUitzonderenVanM4 : geenUitgezonderd),
        [UITZONDEREN]: ok({ zaak: 'M-4', uitgezonderdTotEnMet: '2043-06-30' }),
      },
      handeling: async (pagina) => {
        await vulIn(pagina);
        await pagina.getByRole('button', { name: 'Zaak uitzonderen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Zaak 2026-000004 is uitgezonderd van vernietigen/),
    },
    {
      naam: 'andere-einddatum',
      beschrijving: 'Een andere einddatum voor een uitgezonderde zaak, zonder reden: de fout bij het veld',
      adres: ADRES,
      bff: { [LIJST]: ok(tweeZaken), [UITGEZONDERD]: ok(tweeUitgezonderd) },
      handeling: async (pagina) => {
        await pagina.getByRole('button', { name: 'Andere einddatum kiezen voor zaak 2026-000005' }).click();
        await pagina.getByRole('button', { name: 'Einddatum wijzigen' }).click();
      },
      klaar: (pagina) => pagina.getByText('Vul een reden in.'),
    },
    {
      naam: 'peildatum',
      beschrijving: 'Met een peildatum in het adres: de lijst en het overzicht van die dag, zonder knoppen',
      adres: `${ADRES}?peildatum=${tweeZaken.peildatum}`,
      bff: { [LIJST]: ok(tweeZaken), [UITGEZONDERD]: ok(tweeUitgezonderd) },
      klaar: overzicht,
    },
    {
      naam: 'leeg',
      beschrijving: 'Geen zaak voorbij de bewaartermijn, en geen uitgezonderd',
      adres: ADRES,
      bff: { [LIJST]: ok(leeg), [UITGEZONDERD]: ok(geenUitgezonderd) },
      klaar: (pagina) => pagina.getByText('Er staan geen zaken van jouw teams op de vernietigingslijst.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De lijst en het overzicht konden niet worden opgehaald',
      adres: ADRES,
      bff: { [LIJST]: { status: 500 }, [UITGEZONDERD]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').nth(1),
    },
  ],
};
