import type { Page } from 'playwright';
import { gebruik, gebruikNogNiets, gebruikUit } from '../../../apps/werkplek/src/voorbeelden/gebruik.ts';
import { beheerder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Hoe vaak de schermen en formulieren van de werkplek worden gebruikt (R-087, ADR-0054), met aan- en uitzetten. De voorbeelden zijn die van de componenttests
// (`apps/werkplek/src/BeheerGebruikScherm.test.tsx`).

const ADRES = '/beheer/inrichting/gebruik';
const GEBRUIK = `GET /api${ADRES}`;
const klik = (naam: string) => (pagina: Page) => pagina.getByRole('button', { name: naam }).click();

export const scherm: Scherm = {
  titel: 'Het gebruik van de schermen',
  wie: beheerder,
  toestanden: [
    {
      naam: 'gebruik',
      beschrijving:
        'Per rol hoe vaak een scherm is geopend en waar een formulier stopt, ook wat niemand gebruikte; een rol met te weinig medewerkers telt niet mee',
      adres: ADRES,
      bff: { [GEBRUIK]: ok(gebruik) },
      klaar: (pagina) => pagina.getByRole('table', { name: 'Formulieren van de consulent' }),
    },
    {
      naam: 'staat-uit',
      beschrijving: 'De gemeente telt niet; zo begint elke gemeente',
      adres: ADRES,
      bff: { [GEBRUIK]: ok(gebruikUit) },
      klaar: (pagina) => pagina.getByText('Het tellen staat uit.'),
    },
    {
      naam: 'aanzetten-vraag',
      beschrijving: 'De vraag vooraf: vertel het de medewerkers, en vraag de ondernemingsraad of instemming nodig is',
      adres: ADRES,
      bff: { [GEBRUIK]: ok(gebruikUit) },
      handeling: klik('Tellen aanzetten'),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, aanzetten' }),
    },
    {
      naam: 'nog-niets-geteld',
      beschrijving: 'Het tellen staat net aan',
      adres: ADRES,
      bff: { [GEBRUIK]: ok(gebruikNogNiets) },
      klaar: (pagina) => pagina.getByText('Er is nog niets geteld.'),
    },
    {
      naam: 'uitzetten-vraag',
      beschrijving: 'De vraag vooraf: alle aantallen gaan weg',
      adres: ADRES,
      bff: { [GEBRUIK]: ok(gebruik) },
      handeling: klik('Tellen uitzetten'),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, uitzetten' }),
    },
  ],
};
