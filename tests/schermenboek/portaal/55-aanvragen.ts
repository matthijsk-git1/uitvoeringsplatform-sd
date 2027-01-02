import type { Page } from 'playwright';
import { aangevraagd } from '../../../apps/portaal/src/voorbeelden/aangevraagd.ts';
import {
  aanvraagGedaan,
  nogGeenAanvraag,
  nogGeenAanvraagZonderInstemming,
} from '../../../apps/portaal/src/voorbeelden/aanvraag.ts';
import { kees } from '../../../apps/portaal/src/voorbeelden/eigen-gegevens.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { doorgestuurdeZaak, zaak } from '../../../apps/portaal/src/voorbeelden/zaak.ts';
import { type Antwoord, nietGevonden, ok, type Scherm } from '../scherm.ts';

// Een aanvraag doen bij een eigen melding (R-025): de voorziening kiezen, de naam en het adres uit de BRP, de
// instemming met het portaal (besluit 9) en bevestigen; daarna de ontvangstbevestiging met de uiterste beslisdatum.
const adres = `/meldingen/${zaak.id}/aanvragen`;
const AANVRAAG = `GET /api/portaal/meldingen/${zaak.id}/aanvraag`;
const AANVRAGEN = `POST /api/portaal/meldingen/${zaak.id}/aanvraag`;
const GEGEVENS = 'GET /api/portaal/mijn-gegevens';

const formulier = (aanvragen?: Antwoord) => ({
  [AANVRAAG]: ok(nogGeenAanvraag),
  [GEGEVENS]: ok(kees),
  ...(aanvragen === undefined ? {} : { [AANVRAGEN]: aanvragen }),
});

async function bevestig(pagina: Page): Promise<void> {
  await pagina.getByRole('radio', { name: 'hulp bij het huishouden' }).check();
  await pagina.getByRole('button', { name: 'Aanvraag bevestigen' }).click();
}

export const scherm: Scherm = {
  titel: 'Aanvraag doen',
  wie: inwoner,
  toestanden: [
    {
      naam: 'formulier',
      beschrijving: 'De voorziening kiezen, met de gegevens uit de BRP en de instemming met het portaal',
      adres,
      bff: formulier(),
      klaar: (pagina) => pagina.getByRole('group', { name: 'Wat vraagt u aan?' }),
    },
    {
      naam: 'zonder-instemming',
      beschrijving: 'De inwoner stemde nog niet in met berichten via het portaal: hij kan dat hier alsnog doen',
      adres,
      bff: { [AANVRAAG]: ok(nogGeenAanvraagZonderInstemming), [GEGEVENS]: ok(kees) },
      klaar: (pagina) => pagina.getByText(/^U heeft nog niet ingestemd met berichten/),
    },
    {
      naam: 'alsnog-instemmen',
      beschrijving: 'De inwoner kruist aan dat hij berichten via Mijn Wmo wil ontvangen',
      adres,
      bff: { [AANVRAAG]: ok(nogGeenAanvraagZonderInstemming), [GEGEVENS]: ok(kees) },
      handeling: (pagina) =>
        pagina.getByRole('checkbox', { name: 'Ik ontvang berichten van de gemeente via Mijn Wmo' }).check(),
      klaar: (pagina) => pagina.getByRole('checkbox', { name: 'Ik ontvang berichten van de gemeente via Mijn Wmo' }),
    },
    {
      naam: 'zonder-keuze',
      beschrijving: 'Bevestigen zonder keuze: een fout bij de groep',
      adres,
      bff: formulier(),
      handeling: (pagina) => pagina.getByRole('button', { name: 'Aanvraag bevestigen' }).click(),
      klaar: (pagina) => pagina.getByText('Kies wat u aanvraagt.'),
    },
    {
      naam: 'ontvangen',
      beschrijving: 'De ontvangstbevestiging: wat is aangevraagd, wanneer, en de uiterste beslisdatum',
      adres,
      bff: formulier({ status: 201, lichaam: aangevraagd }),
      handeling: bevestig,
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' }),
    },
    {
      naam: 'nog-niet-mogelijk',
      beschrijving: 'De API weigert (422): aanvragen kan pas na het onderzoek of na zes weken (R-016)',
      adres,
      bff: formulier({ status: 422 }),
      handeling: bevestig,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/U kunt nog geen aanvraag doen/),
    },
    {
      naam: 'bezet',
      beschrijving: 'De melding is even bezet (503 met Retry-After): de aanvraag is niet verstuurd',
      adres,
      bff: formulier({ status: 503, headers: { 'Retry-After': '2' } }),
      handeling: bevestig,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw aanvraag is niet verstuurd/),
    },
    {
      naam: 'fout-bij-versturen',
      beschrijving: 'De aanvraag kon niet worden verstuurd',
      adres,
      bff: formulier({ status: 500 }),
      handeling: bevestig,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw aanvraag kon niet worden verstuurd/),
    },
    {
      naam: 'al-aangevraagd',
      beschrijving: 'Er is al een aanvraag bij deze melding: geen formulier',
      adres,
      bff: { [AANVRAAG]: ok(aanvraagGedaan), [GEGEVENS]: ok(kees) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'U heeft al een aanvraag gedaan' }),
    },
    {
      naam: 'doorgestuurd',
      beschrijving: 'De gemeente stuurde de melding door: hier kan geen aanvraag meer (R-091)',
      adres,
      bff: { [AANVRAAG]: ok({ ...nogGeenAanvraag, einde: doorgestuurdeZaak.einde }), [GEGEVENS]: ok(kees) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'U kunt hier geen aanvraag meer doen' }),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet gevonden, of niet van u (404)',
      adres,
      bff: { [AANVRAAG]: nietGevonden, [GEGEVENS]: ok(kees) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Melding niet gevonden' }),
    },
    {
      naam: 'fout',
      beschrijving: 'De aanvraag kon niet worden opgehaald',
      adres,
      bff: { [AANVRAAG]: { status: 500 }, [GEGEVENS]: ok(kees) },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/De aanvraag kon niet worden opgehaald/),
    },
  ],
};
