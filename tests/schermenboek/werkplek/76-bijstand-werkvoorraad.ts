import {
  bijstandswerkvoorraad,
  legeBijstandswerkvoorraad,
  werkvoorraadMetBesluiten,
} from '../../../apps/werkplek/src/voorbeelden/bijstandswerkvoorraad.ts';
import { geslotenBijIvo } from '../../../apps/werkplek/src/voorbeelden/gesloten-dossier.ts';
import { consulentInDrieDomeinen, inkomensconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// De werkvoorraad van de inkomensconsulent (R-072 van inkomen): de aanvragen voor bijzondere bijstand die aan jou zijn toegewezen. Voor een
// inkomensconsulent het startscherm; wie ook in een ander domein werkt, wisselt in de kop. De voorbeelden zijn die van de componenttests
// (`apps/werkplek/src/Bijstandschermen.test.tsx`).

const LIJST = 'GET /api/inkomen/werkvoorraad';
const OPPAKKEN = 'POST /api/inkomen/aanvragen/IA-1/oppakken';

export const scherm: Scherm = {
  titel: 'Werkvoorraad bijzondere bijstand',
  wie: inkomensconsulent,
  toestanden: [
    {
      naam: 'vol',
      beschrijving:
        'Drie aanvragen: in behandeling, nog op te pakken en buiten de route, en één waarvan de termijn stilstaat',
      adres: '/',
      bff: { [LIJST]: ok(bijstandswerkvoorraad) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Werkvoorraad bijzondere bijstand/ }),
    },
    {
      naam: 'opgepakt',
      beschrijving: '2027-000007 opgepakt: het bericht erboven, en de aanvraag is in behandeling, zonder knop',
      adres: '/',
      bff: {
        [LIJST]: (eerder) =>
          ok(
            eerder.includes(OPPAKKEN)
              ? bijstandswerkvoorraad.map((a) => (a.id === 'IA-1' ? { ...a, stand: 'in behandeling' } : a))
              : bijstandswerkvoorraad,
          ),
        [OPPAKKEN]: ok({ id: 'IA-1', stand: 'in behandeling' }),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Oppakken aanvraag 2027-000007' }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText(/2027-000007/),
    },
    {
      naam: 'besluiten',
      beschrijving:
        'De stand van het besluit: teruggestuurd, wacht op vaststellen, en bekendgemaakt onderaan, met op wie elke aanvraag wacht',
      adres: '/',
      bff: { [LIJST]: ok(werkvoorraadMetBesluiten) },
      klaar: (pagina) => pagina.getByRole('table').getByText('besluit teruggestuurd'),
    },
    {
      naam: 'gesloten-dossier',
      beschrijving: 'Een gesloten dossier gevonden op zaaknummer, onder de lijst',
      adres: '/',
      bff: { [LIJST]: ok(bijstandswerkvoorraad), 'GET /api/inkomen/gesloten-dossiers/2027-000007': ok(geslotenBijIvo) },
      async handeling(pagina) {
        await pagina.getByLabel('Zaaknummer van het gesloten dossier').fill('2027-000007');
        await pagina.getByRole('button', { name: 'Zoeken' }).click();
      },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Dossier 2027-000007 openen' }),
    },
    {
      naam: 'leeg',
      beschrijving: 'Er is geen aanvraag aan jou toegewezen',
      adres: '/',
      bff: { [LIJST]: ok(legeBijstandswerkvoorraad) },
      klaar: (pagina) => pagina.getByText(/^Er zijn geen aanvragen voor bijzondere bijstand/),
    },
    {
      naam: 'niet-opgehaald',
      beschrijving: 'De lijst is niet op te halen: een fout, geen lege lijst',
      adres: '/',
      bff: { [LIJST]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/kon niet worden opgehaald/),
    },
    {
      naam: 'drie-domeinen',
      beschrijving: 'Een consulent die ook voor de Wmo en Jeugd werkt: in de kop één link per domein',
      wie: consulentInDrieDomeinen,
      adres: '/bijstand',
      bff: { [LIJST]: ok(bijstandswerkvoorraad) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Jeugd', exact: true }),
    },
  ],
};
