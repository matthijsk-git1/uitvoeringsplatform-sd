import { consulentInTweeDomeinen, jeugdconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  jeugdwerkvoorraad,
  jeugdwerkvoorraadMetBesluit,
  legeJeugdwerkvoorraad,
} from '../../../apps/werkplek/src/voorbeelden/jeugdwerkvoorraad.ts';
import { ok, type Scherm } from '../scherm.ts';

// De werkvoorraad van de jeugdconsulent (R-041 van jeugd): de aanvragen die aan jou zijn toegewezen, op volgorde van de
// uiterste datum van het besluit. Voor een jeugdconsulent het startscherm; wie ook voor de Wmo werkt, wisselt in de kop.
// De voorbeelden zijn die van de componenttests (`apps/werkplek/src/Jeugdschermen.test.tsx`).

const LIJST = 'GET /api/jeugd/werkvoorraad';
const OPPAKKEN = 'POST /api/jeugd/aanvragen/JA-1/oppakken';

export const scherm: Scherm = {
  titel: 'Werkvoorraad Jeugd',
  wie: jeugdconsulent,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Drie aanvragen: in behandeling, nog op te pakken, en één zonder te berekenen beslisdatum',
      adres: '/',
      bff: { [LIJST]: ok(jeugdwerkvoorraad) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Werkvoorraad Jeugd/ }),
    },
    {
      naam: 'opgepakt',
      beschrijving: '2026-000041 opgepakt: het bericht erboven, en de aanvraag is in behandeling, zonder knop',
      adres: '/',
      bff: {
        [LIJST]: (eerder) =>
          ok(
            eerder.includes(OPPAKKEN)
              ? jeugdwerkvoorraad.map((a) => (a.id === 'JA-1' ? { ...a, stand: 'in behandeling' } : a))
              : jeugdwerkvoorraad,
          ),
        [OPPAKKEN]: ok({ id: 'JA-1', stand: 'in behandeling' }),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Oppakken aanvraag 2026-000041' }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText(/2026-000041/),
    },
    {
      naam: 'besloten',
      beschrijving: 'Een aanvraag waarover al is besloten staat onderaan, met de taken die nog open zijn',
      adres: '/',
      bff: { [LIJST]: ok([...jeugdwerkvoorraad.slice(1), ...jeugdwerkvoorraadMetBesluit]) },
      klaar: (pagina) => pagina.getByText('besluit bekendgemaakt', { exact: true }),
    },
    {
      naam: 'leeg',
      beschrijving: 'Er is geen aanvraag aan jou toegewezen',
      adres: '/',
      bff: { [LIJST]: ok(legeJeugdwerkvoorraad) },
      klaar: (pagina) => pagina.getByText(/^Er zijn geen aanvragen voor jeugdhulp/),
    },
    {
      naam: 'niet-opgehaald',
      beschrijving: 'De lijst is niet op te halen: een fout, geen lege lijst',
      adres: '/',
      bff: { [LIJST]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/kon niet worden opgehaald/),
    },
    {
      naam: 'twee-domeinen',
      beschrijving:
        'Een consulent die ook voor de Wmo werkt: in de kop de weg naar de Wmo, nooit één gezamenlijke lijst',
      wie: consulentInTweeDomeinen,
      adres: '/jeugd',
      bff: { [LIJST]: ok(jeugdwerkvoorraad) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Wmo', exact: true }),
    },
  ],
};
