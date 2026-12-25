import type { Page } from 'playwright';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { jeugdhulpAangevraagd } from '../../../apps/portaal/src/voorbeelden/jeugdhulp-aangevraagd.ts';
import { eenKind, geenKinderen } from '../../../apps/portaal/src/voorbeelden/kinderen.ts';
import { type Antwoord, nietGevonden, ok, type Scherm } from '../scherm.ts';

// Een ouder vraagt jeugdhulp aan voor een kind (R-037, R-038): alleen kinderen voor wie dat nu mag, en bij een
// weigering geen reden.
const adres = '/jeugd/aanvragen';
const KINDEREN = 'GET /api/portaal/jeugd/kinderen';

const formulier = (aanvragen?: Antwoord) => ({
  [KINDEREN]: ok(eenKind),
  ...(aanvragen === undefined ? {} : { 'POST /api/portaal/jeugd/aanvragen': aanvragen }),
});

async function verstuur(pagina: Page): Promise<void> {
  await pagina.getByRole('radio', { name: 'Kyona (7 jaar)' }).check();
  await pagina
    .getByRole('textbox', { name: 'Waar heeft uw kind hulp bij nodig?' })
    .fill('Mijn kind slaapt slecht en wil niet naar school. (synthetisch)');
  await pagina.getByRole('button', { name: 'Aanvraag versturen' }).click();
}

export const scherm: Scherm = {
  titel: 'Jeugdhulp aanvragen',
  wie: inwoner,
  toestanden: [
    {
      naam: 'formulier',
      beschrijving: 'Een ouder met gezag kiest het kind en beschrijft wat er speelt',
      adres,
      bff: formulier(),
      klaar: (pagina) => pagina.getByRole('group', { name: 'Voor wie vraagt u hulp?' }),
    },
    {
      naam: 'niet-ingevuld',
      beschrijving: 'Versturen zonder keuze en zonder hulpvraag: een fout bij elk veld',
      adres,
      bff: formulier(),
      handeling: (pagina) => pagina.getByRole('button', { name: 'Aanvraag versturen' }).click(),
      klaar: (pagina) => pagina.getByText('Kies voor wie u hulp vraagt.'),
    },
    {
      naam: 'ontvangen',
      beschrijving: 'De ontvangstbevestiging, met de uiterste beslisdatum en de vertrouwenspersoon',
      adres,
      bff: formulier({ status: 201, lichaam: jeugdhulpAangevraagd }),
      handeling: verstuur,
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' }),
    },
    {
      naam: 'geen-kind',
      beschrijving: 'Geen kind voor wie deze ouder nu mag aanvragen: geen formulier en geen reden',
      adres,
      bff: { [KINDEREN]: ok(geenKinderen) },
      klaar: (pagina) => pagina.getByText('U kunt nu niet via dit portaal jeugdhulp aanvragen.'),
    },
    {
      naam: 'geweigerd',
      beschrijving: 'De API weigert bij het versturen (404): hetzelfde als zonder kind',
      adres,
      bff: formulier(nietGevonden),
      handeling: verstuur,
      klaar: (pagina) => pagina.getByText('U kunt nu niet via dit portaal jeugdhulp aanvragen.'),
    },
    {
      naam: 'niet-ingesteld',
      beschrijving: 'De gemeente heeft nog geen Jeugdteam ingesteld (422)',
      adres,
      bff: formulier({ status: 422 }),
      handeling: verstuur,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Bij uw gemeente kunt u nog geen jeugdhulp aanvragen/),
    },
    {
      naam: 'fout-bij-versturen',
      beschrijving: 'De aanvraag kon niet worden verstuurd; wat is ingevuld blijft staan',
      adres,
      bff: formulier({ status: 500 }),
      handeling: verstuur,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw aanvraag kon niet worden verstuurd/),
    },
    {
      naam: 'al-ontvangen',
      beschrijving: 'De eerste poging kwam aan, en daarna veranderde de ouder nog iets (409, ADR-0046)',
      adres,
      bff: formulier({ status: 409, lichaam: { reden: 'al ontvangen' } }),
      handeling: verstuur,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Uw aanvraag was al ontvangen/),
    },
    {
      naam: 'fout',
      beschrijving: 'De kinderen konden niet worden opgehaald',
      adres,
      bff: { [KINDEREN]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/konden niet worden opgehaald/),
    },
  ],
};
