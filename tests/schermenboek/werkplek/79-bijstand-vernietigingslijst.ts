import type { Page } from 'playwright';
import {
  nietsUitgezonderd,
  uitgezonderdeDossiers,
} from '../../../apps/werkplek/src/voorbeelden/bijstandsuitzonderingen.ts';
import {
  dossiersTeVernietigen,
  nietsTeVernietigen,
  noraAkkoord,
} from '../../../apps/werkplek/src/voorbeelden/bijstandsvernietiging.ts';
import { inkomensteamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// De vernietigingslijst van bijzondere bijstand (R-073 van inkomen, ADR-0041): de gesloten dossiers van het eigen team voorbij de bewaartermijn, met alleen
// vaste velden, en eronder wat is uitgezonderd (V-I35). De inkomensteamleider geeft akkoord met een verklaring over bezwaar en beroep, of zondert een dossier uit; de werkplek vernietigt niets. De
// voorbeelden zijn die van de componenttests (`apps/werkplek/src/Bijstandvernietigingslijst.test.tsx`).

const LIJST = 'GET /api/inkomen/vernietigingslijst';
const UITGEZONDERD = 'GET /api/inkomen/vernietigingslijst/uitgezonderd';
const ADRES = '/bijstand/vernietigingslijst';
const openAkkoord = (pagina: Page) =>
  pagina.getByRole('button', { name: 'Akkoord geven op het vernietigen van dossier 2027-000004' }).click();
const openUitzonderen = (pagina: Page) =>
  pagina.getByRole('button', { name: 'Uitzonderen: dossier 2027-000004 nog niet vernietigen' }).click();
const verklaring = (pagina: Page) => pagina.getByRole('checkbox', { name: /^Ik heb nagegaan/ });
const klik = (pagina: Page, naam: string) => pagina.getByRole('button', { name: naam, exact: true }).click();

export const scherm: Scherm = {
  titel: 'Vernietigingslijst bijzondere bijstand',
  wie: inkomensteamleider,
  toestanden: [
    {
      naam: 'vol',
      beschrijving:
        'Drie dossiers voorbij de bewaartermijn, de vroegste eerst: één heeft akkoord, twee wachten op controle. Eronder de dossiers die zijn uitgezonderd, met tot wanneer, waarom en wie',
      adres: ADRES,
      bff: { [LIJST]: ok(dossiersTeVernietigen), [UITGEZONDERD]: ok(uitgezonderdeDossiers) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Uitgezonderd van vernietigen/ }),
    },
    {
      naam: 'akkoord',
      beschrijving: 'Het formulier onder het dossier, met de verklaring dat er geen bezwaar of beroep loopt',
      adres: ADRES,
      bff: { [LIJST]: ok(dossiersTeVernietigen), [UITGEZONDERD]: ok(nietsUitgezonderd) },
      handeling: openAkkoord,
      klaar: verklaring,
    },
    {
      naam: 'akkoord-zonder-verklaring',
      beschrijving: 'Akkoord zonder de verklaring: de fout bij het vakje, en er is niets vastgelegd',
      adres: ADRES,
      bff: { [LIJST]: ok(dossiersTeVernietigen), [UITGEZONDERD]: ok(nietsUitgezonderd) },
      async handeling(pagina) {
        await openAkkoord(pagina);
        await klik(pagina, 'Akkoord vastleggen');
      },
      klaar: (pagina) => pagina.getByText('Ga dit eerst na, en vink het dan aan.').first(),
    },
    {
      naam: 'akkoord-vastgelegd',
      beschrijving: 'Na het akkoord: de bevestiging, en het dossier heeft akkoord; vernietigen doet beheer',
      adres: ADRES,
      bff: {
        [LIJST]: ok(dossiersTeVernietigen),
        [UITGEZONDERD]: ok(nietsUitgezonderd),
        'POST /api/inkomen/vernietigingslijst/IA-4/akkoord': ok(noraAkkoord[0]),
      },
      async handeling(pagina) {
        await openAkkoord(pagina);
        await verklaring(pagina).check();
        await klik(pagina, 'Akkoord vastleggen');
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Akkoord op het vernietigen van dossier 2027-000004/),
    },
    {
      naam: 'uitzonderen-leeg',
      beschrijving: 'Uitzonderen zonder reden en zonder laatste dag: de fout bij elk veld',
      adres: ADRES,
      bff: { [LIJST]: ok(dossiersTeVernietigen), [UITGEZONDERD]: ok(nietsUitgezonderd) },
      async handeling(pagina) {
        await openUitzonderen(pagina);
        await klik(pagina, 'Dossier uitzonderen');
      },
      klaar: (pagina) => pagina.getByText('Vul in tot en met welke dag het dossier blijft.').first(),
    },
    {
      naam: 'uitgezonderd',
      beschrijving: 'Na het uitzonderen: tot wanneer het dossier blijft, en het staat niet meer op de lijst',
      adres: ADRES,
      bff: {
        [LIJST]: ok(dossiersTeVernietigen),
        [UITGEZONDERD]: ok(nietsUitgezonderd),
        'POST /api/inkomen/vernietigingslijst/IA-4/uitzonderen': ok({
          id: 'IA-4',
          uitgezonderdTotEnMet: '2038-06-30',
        }),
      },
      async handeling(pagina) {
        await openUitzonderen(pagina);
        await pagina.getByRole('textbox', { name: 'Reden' }).fill('Er loopt nog een bezwaar.');
        await pagina.getByLabel('Laatste dag').fill('2038-06-30');
        await klik(pagina, 'Dossier uitzonderen');
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Dossier 2027-000004 blijft tot en met/),
    },
    {
      naam: 'andere-laatste-dag',
      beschrijving: 'Een andere laatste dag voor een uitgezonderd dossier, zonder reden: de fout bij het veld (V-I35)',
      adres: ADRES,
      bff: { [LIJST]: ok(dossiersTeVernietigen), [UITGEZONDERD]: ok(uitgezonderdeDossiers) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Andere laatste dag kiezen voor dossier 2027-000005' }).click();
        await klik(pagina, 'Laatste dag wijzigen');
      },
      klaar: (pagina) => pagina.getByText('Schrijf waarom de laatste dag verandert.').first(),
    },
    {
      naam: 'leeg',
      beschrijving: 'Geen dossier voorbij de bewaartermijn, en geen uitgezonderd',
      adres: ADRES,
      bff: { [LIJST]: ok(nietsTeVernietigen), [UITGEZONDERD]: ok(nietsUitgezonderd) },
      klaar: (pagina) => pagina.getByText('Er staan geen dossiers van jouw team op de vernietigingslijst.'),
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
