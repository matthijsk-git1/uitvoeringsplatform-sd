import { consulentInTweeDomeinen, jeugdconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { geslotenJeugdzaken } from '../../../apps/werkplek/src/voorbeelden/jeugdgesloten.ts';
import {
  groteJeugdwerkvoorraad,
  jeugdwerkvoorraad,
  jeugdwerkvoorraadMetBesluit,
  jeugdwerkvoorraadNaVerwijzing,
  jeugdwerkvoorraadStaatStil,
  legeJeugdwerkvoorraad,
} from '../../../apps/werkplek/src/voorbeelden/jeugdwerkvoorraad.ts';
import { ok, type Scherm } from '../scherm.ts';

// De werkvoorraad van de jeugdconsulent (R-041 van jeugd): de aanvragen die aan jou zijn toegewezen, op volgorde van de
// uiterste datum van het besluit. Voor een jeugdconsulent het startscherm; wie ook voor de Wmo werkt, wisselt in de kop.
// De voorbeelden zijn die van de componenttests (`apps/werkplek/src/Jeugdschermen.test.tsx`).

const LIJST = 'GET /api/jeugd/werkvoorraad';
const GESLOTEN = 'GET /api/jeugd/werkvoorraad/gesloten';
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
      naam: 'staat-stil',
      beschrijving: 'De ouder geeft nog een aanvulling: de termijn staat stil, zonder uiterste datum (R-094)',
      adres: '/',
      bff: { [LIJST]: ok(jeugdwerkvoorraadStaatStil) },
      klaar: (pagina) => pagina.getByText('staat stil, wacht op stukken'),
    },
    {
      naam: 'na-verwijzing',
      beschrijving: 'Een zaak die met een verwijzing van de huisarts begon: dat staat bij de ontvangst (R-111)',
      adres: '/',
      bff: { [LIJST]: ok(jeugdwerkvoorraadNaVerwijzing) },
      klaar: (pagina) => pagina.getByText(/na een verwijzing/).first(),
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
      naam: 'lange-lijst',
      beschrijving: 'Twintig aanvragen met elke termijnstatus: de aantallen bij de filters, en vijftien per pagina',
      adres: '/',
      bff: { [LIJST]: ok(groteJeugdwerkvoorraad) },
      klaar: (pagina) => pagina.getByText('1 tot en met 15 van 20'),
    },
    {
      naam: 'met-uitleg',
      beschrijving: 'De datum van ontvangst en de uitleg bij alle termijnen, met één knop aangezet',
      adres: '/',
      bff: { [LIJST]: ok(jeugdwerkvoorraad) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Toon uitleg bij de termijnen' }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Verberg uitleg bij de termijnen' }),
    },
    {
      naam: 'let-op',
      beschrijving: 'Alleen de aanvragen waar binnen veertien dagen een besluit nodig is',
      adres: '/',
      bff: { [LIJST]: ok(groteJeugdwerkvoorraad) },
      handeling: (pagina) => pagina.getByRole('radio', { name: 'Let op' }).check(),
      klaar: (pagina) => pagina.getByText(/^1 van 20 aanvragen/),
    },
    {
      naam: 'gesloten-zaken',
      beschrijving: 'Zaken die je zonder besluit sloot, met de weg om ze weer te openen (R-096)',
      adres: '/',
      bff: { [LIJST]: ok(legeJeugdwerkvoorraad), [GESLOTEN]: ok(geslotenJeugdzaken) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Gesloten zaken tonen' }).click(),
      klaar: (pagina) => pagina.getByRole('table', { name: /^Zaken die zonder besluit zijn gesloten/ }),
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
