import { ok, type Scherm } from '../scherm.ts';
import { correctie, inwoner } from './voorbeelden.ts';

// Eén correctieverzoek met de afhandeling (R-017): nog open, verwerkt in een nieuwe versie, of niet overgenomen met de
// uitleg van de consulent (V4: wat de consulent in de werkplek doet, ziet de inwoner hier).
const pad = (id: string) => `/meldingen/${correctie.melding}/correcties/${id}`;
const api = (id: string) => `GET /api/portaal/meldingen/${correctie.melding}/verslag/correcties/${id}`;
const open = { ...correctie, id: 'CV-2', status: 'open' as const, uitleg: null };
const verwerkt = { ...correctie, id: 'CV-3', status: 'verwerkt' as const, uitleg: null, nieuweVersie: 2 };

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
      adres: pad(correctie.id),
      bff: { [api(correctie.id)]: ok(correctie) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 2, name: 'Uitleg van de consulent' }),
    },
  ],
};
