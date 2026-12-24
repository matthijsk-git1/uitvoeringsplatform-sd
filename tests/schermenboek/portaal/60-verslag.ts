import type { Page } from 'playwright';
import { correctieGevraagd } from '../../../apps/portaal/src/voorbeelden/correctie-gevraagd.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { reactieOpgeslagen } from '../../../apps/portaal/src/voorbeelden/reactie.ts';
import { verslag, verslagMetReactie } from '../../../apps/portaal/src/voorbeelden/verslag.ts';
import { type Antwoord, nietGevonden, ok, type Scherm } from '../scherm.ts';

// Het verslag van het onderzoek (R-014), met reageren (R-015) en correctie vragen (R-017). Geen verslag of niet van u
// is voor het portaal hetzelfde (404).
const adres = `/meldingen/${verslag.melding}/verslag`;
const LEZEN = `GET /api/portaal/meldingen/${verslag.melding}/verslag`;
const REAGEREN = `POST /api/portaal/meldingen/${verslag.melding}/verslag/reactie`;
const CORRECTIE = `POST /api/portaal/meldingen/${verslag.melding}/verslag/correcties`;

async function reageer(pagina: Page): Promise<void> {
  await pagina.getByRole('radio', { name: 'Ja, het verslag klopt' }).check();
  await pagina.getByRole('radio', { name: 'Ja, ik ben het eens' }).check();
  await pagina.getByRole('radio', { name: 'Ja, ik wil een aanvraag doen' }).check();
  await pagina.getByRole('button', { name: 'Reactie versturen' }).click();
}

async function vraagCorrectie(pagina: Page): Promise<void> {
  await pagina
    .getByRole('textbox', { name: 'Wat moet er anders in het verslag?' })
    .fill('Synthetisch: bij onderwerp a staat niet wat ik zei.');
  await pagina.getByRole('button', { name: 'Correctie vragen' }).click();
}

const met = (route: string, antwoord: Antwoord) => ({ [LEZEN]: ok(verslag), [route]: antwoord });

export const scherm: Scherm = {
  titel: 'Verslag',
  wie: inwoner,
  toestanden: [
    {
      naam: 'verstrekt',
      beschrijving: 'Het verstrekte verslag, met een correctieverzoek',
      adres,
      bff: { [LEZEN]: ok(verslag) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Verslag van het onderzoek' }),
    },
    {
      naam: 'met-reactie',
      beschrijving: 'De inwoner reageerde al: de laatste reactie staat erboven',
      adres,
      bff: { [LEZEN]: ok(verslagMetReactie) },
      klaar: (pagina) => pagina.getByText(/Uw laatste reactie:/),
    },
    {
      naam: 'reactie-opgeslagen',
      beschrijving: 'Gereageerd op de drie vragen',
      adres,
      bff: met(REAGEREN, ok(reactieOpgeslagen)),
      handeling: reageer,
      klaar: (pagina) => pagina.getByRole('status').getByText('Uw reactie is opgeslagen.'),
    },
    {
      naam: 'reactie-zonder-keuze',
      beschrijving: 'Reageren zonder te zeggen of het verslag klopt',
      adres,
      bff: { [LEZEN]: ok(verslag) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Reactie versturen' }).click(),
      klaar: (pagina) => pagina.getByRole('alert').getByText('Geef aan of het verslag klopt.'),
    },
    {
      naam: 'reactie-bezet',
      beschrijving: 'Reageren terwijl de melding even bezet is (503 met Retry-After): niet opgeslagen',
      adres,
      bff: met(REAGEREN, { status: 503, headers: { 'Retry-After': '2' } }),
      handeling: reageer,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw reactie is niet opgeslagen/),
    },
    {
      naam: 'reactie-fout',
      beschrijving: 'De reactie kon niet worden opgeslagen',
      adres,
      bff: met(REAGEREN, { status: 500 }),
      handeling: reageer,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw reactie kon niet worden opgeslagen/),
    },
    {
      naam: 'correctie-gevraagd',
      beschrijving: 'Een correctie gevraagd: het nieuwe verzoek staat open in de lijst',
      adres,
      bff: met(CORRECTIE, { status: 201, lichaam: correctieGevraagd }),
      handeling: vraagCorrectie,
      klaar: (pagina) => pagina.getByRole('status').getByText('Uw correctieverzoek is verstuurd.'),
    },
    {
      naam: 'correctie-leeg',
      beschrijving: 'Een correctie vragen zonder tekst: een fout bij het veld',
      adres,
      bff: { [LEZEN]: ok(verslag) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Correctie vragen' }).click(),
      klaar: (pagina) => pagina.getByText('Schrijf op wat er anders moet.'),
    },
    {
      naam: 'correctie-bezet',
      beschrijving: 'Een correctie vragen terwijl de melding even bezet is (503 met Retry-After): niet verstuurd',
      adres,
      bff: met(CORRECTIE, { status: 503, headers: { 'Retry-After': '1' } }),
      handeling: vraagCorrectie,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw correctieverzoek is niet verstuurd/),
    },
    {
      naam: 'correctie-verslag-veranderd',
      beschrijving: 'De gemeente deelde intussen versie 2 (409, GC-209): die staat er nu, en de tekst is er nog',
      adres,
      bff: met(CORRECTIE, { status: 409, lichaam: { reden: 'verslag veranderd' } }),
      handeling: async (pagina) => {
        await pagina.route(`**/api/portaal/meldingen/${verslag.melding}/verslag`, (route) =>
          route.fulfill({ json: { ...verslag, versie: 2, verstrektOp: '2026-10-29T09:00:00.000Z' } }),
        );
        await vraagCorrectie(pagina);
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^De gemeente heeft het verslag intussen aangepast/),
    },
    {
      naam: 'correctie-al-ontvangen',
      beschrijving: 'De eerste poging kwam aan, en daarna veranderde de inwoner de tekst (409, ADR-0046)',
      adres,
      bff: met(CORRECTIE, { status: 409, lichaam: { reden: 'al ontvangen' } }),
      handeling: vraagCorrectie,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Uw vorige correctieverzoek was al ontvangen/),
    },
    {
      naam: 'correctie-fout',
      beschrijving: 'Het correctieverzoek kon niet worden verstuurd',
      adres,
      bff: met(CORRECTIE, { status: 500 }),
      handeling: vraagCorrectie,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw correctieverzoek kon niet worden verstuurd/),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Nog geen verstrekt verslag, of niet van u (404)',
      adres,
      bff: { [LEZEN]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Verslag niet gevonden' }),
    },
    {
      naam: 'fout',
      beschrijving: 'Het verslag kon niet worden opgehaald',
      adres,
      bff: { [LEZEN]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Het verslag kon niet worden opgehaald/),
    },
  ],
};
