import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  meldingInBehandeling,
  meldingZonderEinddatum,
  nieuweMelding,
} from '../../../apps/werkplek/src/voorbeelden/melding.ts';
import { nietGevonden, ok, PEILDATUM, type Scherm } from '../scherm.ts';

// Eén melding, zoals de werkplek hem na F1 laat zien; F2 vervangt hem door de zaak. De voorbeelden zijn die van
// de componenttests.
const opgepakt = `POST /api/meldingen/${nieuweMelding.id}/oppakken`;

export const scherm: Scherm = {
  titel: 'Melding',
  wie: consulent,
  toestanden: [
    {
      naam: 'nieuw',
      beschrijving: 'Een nieuwe melding, met de knop Oppakken',
      adres: `/meldingen/${nieuweMelding.id}?peildatum=${PEILDATUM}`,
      bff: { [`GET /api/meldingen/${nieuweMelding.id}`]: ok(nieuweMelding) },
      klaar: (pagina) => pagina.getByRole('button', { name: `Oppakken melding ${nieuweMelding.id}` }),
    },
    {
      naam: 'opgepakt',
      beschrijving: 'Na het oppakken: in behandeling, met een bevestiging',
      adres: `/meldingen/${nieuweMelding.id}?peildatum=${PEILDATUM}`,
      bff: {
        [`GET /api/meldingen/${nieuweMelding.id}`]: (eerder) =>
          ok({ ...nieuweMelding, status: eerder.includes(opgepakt) ? 'in behandeling' : 'nieuw' }),
        [opgepakt]: ok({ id: nieuweMelding.id, status: 'in behandeling' }),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: `Oppakken melding ${nieuweMelding.id}` }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText('is opgepakt'),
    },
    {
      naam: 'in-behandeling',
      beschrijving: 'Een melding in behandeling',
      adres: `/meldingen/${meldingInBehandeling.id}?peildatum=${PEILDATUM}`,
      bff: { [`GET /api/meldingen/${meldingInBehandeling.id}`]: ok(meldingInBehandeling) },
      klaar: (pagina) => pagina.getByText('ruim, nog 28 dagen'),
    },
    {
      naam: 'zonder-einddatum',
      beschrijving: 'Een melding waarvan de einddatum nog niet te bepalen is',
      adres: `/meldingen/${meldingZonderEinddatum.id}?peildatum=2027-12-13`,
      bff: { [`GET /api/meldingen/${meldingZonderEinddatum.id}`]: ok(meldingZonderEinddatum) },
      klaar: (pagina) => pagina.getByText(/feestdagentabel dekt 2028 niet volledig/),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet gevonden of niet aan jou toegewezen',
      adres: `/meldingen/M-99?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/meldingen/M-99': nietGevonden },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
