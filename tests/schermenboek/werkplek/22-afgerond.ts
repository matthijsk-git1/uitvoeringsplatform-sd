import { afgerond, nietsAfgerond, veelAfgerond } from '../../../apps/werkplek/src/voorbeelden/afgerond.ts';
import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, PEILDATUM, type Scherm } from '../scherm.ts';

// De lijst Afgerond van de consulent (R-004, AUD-065): een tabblad van de werkvoorraad met een eigen raadpleging.

const LIJST = 'GET /api/werkvoorraad/afgerond';
const adres = `/afgerond?peildatum=${PEILDATUM}`;
export const scherm: Scherm = {
  titel: 'Werkvoorraad, afgerond',
  wie: consulent,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'De vier manieren waarop een zaak klaar is: besluit, ingetrokken, doorgestuurd en gesloten',
      adres,
      bff: { [LIJST]: ok(afgerond) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Afgeronde meldingen/ }),
    },
    {
      naam: 'lange-lijst',
      beschrijving: 'Achttien afgeronde meldingen, vijftien per pagina',
      adres,
      bff: { [LIJST]: ok(veelAfgerond) },
      klaar: (pagina) => pagina.getByText('1 tot en met 15 van 18'),
    },
    {
      naam: 'leeg',
      beschrijving: 'De afgelopen zes weken is er niets afgerond',
      adres,
      bff: { [LIJST]: ok(nietsAfgerond) },
      klaar: (pagina) => pagina.getByText(/geen meldingen van jou die de afgelopen zes weken zijn afgerond/),
    },
    {
      naam: 'fout',
      beschrijving: 'De lijst kon niet worden opgehaald; de tabbladen blijven staan',
      adres,
      bff: { [LIJST]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/konden niet worden opgehaald/),
    },
  ],
};
