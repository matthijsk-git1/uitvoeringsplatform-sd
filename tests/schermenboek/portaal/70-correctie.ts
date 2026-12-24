import { nietOvergenomen, open, verwerkt } from '../../../apps/portaal/src/voorbeelden/correctie.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { nietGevonden, ok, type Scherm } from '../scherm.ts';

// Eén correctieverzoek met de afhandeling (R-017): nog open, verwerkt in een nieuwe versie, of niet overgenomen met de
// uitleg van de consulent (V4: wat de consulent in de werkplek doet, ziet de inwoner hier).
const pad = (id: string) => `/meldingen/${nietOvergenomen.melding}/correcties/${id}`;
const api = (id: string) => `GET /api/portaal/meldingen/${nietOvergenomen.melding}/verslag/correcties/${id}`;

export const scherm: Scherm = {
  titel: 'Correctieverzoek',
  wie: inwoner,
  toestanden: [
    {
      naam: 'open',
      beschrijving: 'Nog open: de consulent bekijkt het verzoek',
      adres: pad(open.id),
      bff: { [api(open.id)]: ok(open) },
      klaar: (pagina) => pagina.getByText('open, de consulent bekijkt uw verzoek'),
    },
    {
      naam: 'verwerkt',
      beschrijving: 'Verwerkt: het verslag is aangepast, in versie 2',
      adres: pad(verwerkt.id),
      bff: { [api(verwerkt.id)]: ok(verwerkt) },
      klaar: (pagina) => pagina.getByText(/De consulent heeft het verslag aangepast/),
    },
    {
      naam: 'niet-overgenomen',
      beschrijving: 'Niet overgenomen, met de uitleg van de consulent',
      adres: pad(nietOvergenomen.id),
      bff: { [api(nietOvergenomen.id)]: ok(nietOvergenomen) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 2, name: 'Uitleg van de consulent' }),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet gevonden, of niet van u (404)',
      adres: pad('CV-9'),
      bff: { [api('CV-9')]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Correctieverzoek niet gevonden' }),
    },
    {
      naam: 'fout',
      beschrijving: 'Het correctieverzoek kon niet worden opgehaald',
      adres: pad(open.id),
      bff: { [api(open.id)]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Het correctieverzoek kon niet worden opgehaald/),
    },
  ],
};
