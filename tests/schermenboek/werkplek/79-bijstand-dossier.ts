import {
  dossierGesloten,
  dossierMetVordering,
  dossierNogOpen,
  dossierTeSluiten,
  dossierZonderCategorie,
} from '../../../apps/werkplek/src/voorbeelden/bijstandsdossier.ts';
import { inkomensconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Het dossier van een aanvraag sluiten, en hoe lang de gemeente het bewaart (R-071 van inkomen; V-I15), voor de consulent. De voorbeelden zijn die van de
// componenttests (`apps/werkplek/src/Bijstanddossier.test.tsx`).

const LEZEN = 'GET /api/inkomen/aanvragen/IA-1/dossier';
const SLUITEN = 'POST /api/inkomen/aanvragen/IA-1/sluiting';
const ADRES = '/bijstand/aanvragen/IA-1/dossier';

export const scherm: Scherm = {
  titel: 'Dossier bijzondere bijstand',
  wie: inkomensconsulent,
  toestanden: [
    {
      naam: 'nog-open',
      beschrijving: 'Alles wat het sluiten kan tegenhouden, met de weg ernaartoe',
      adres: ADRES,
      bff: { [LEZEN]: ok(dossierNogOpen) },
      klaar: (pagina) => pagina.getByText('Sluiten kan nog niet:'),
    },
    {
      naam: 'sluiten',
      beschrijving: 'Er staat niets meer open: de vraag voor het sluiten',
      adres: ADRES,
      bff: { [LEZEN]: ok(dossierTeSluiten) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Dossier sluiten' }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, dossier sluiten' }),
    },
    {
      naam: 'gesloten',
      beschrijving: 'Net gesloten: de bevestiging, en hoe lang de gemeente het dossier bewaart',
      adres: ADRES,
      bff: { [LEZEN]: ok(dossierTeSluiten), [SLUITEN]: ok(dossierGesloten) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Dossier sluiten' }).click();
        await pagina.getByRole('button', { name: 'Ja, dossier sluiten' }).click();
      },
      klaar: (pagina) => pagina.getByText('Vroegste dag van vernietigen'),
    },
    {
      naam: 'vordering',
      beschrijving: 'Er is teruggevorderd: het dossier blijft staan, ook na de bewaartermijn',
      adres: ADRES,
      bff: { [LEZEN]: ok(dossierMetVordering) },
      klaar: (pagina) => pagina.getByText('Er is teruggevorderd.'),
    },
    {
      naam: 'geen-categorie',
      beschrijving: 'De gemeente heeft voor dit besluit geen bewaartermijn ingericht',
      adres: ADRES,
      bff: { [LEZEN]: ok(dossierZonderCategorie) },
      klaar: (pagina) => pagina.getByText(/^Geen categorie/),
    },
  ],
};
