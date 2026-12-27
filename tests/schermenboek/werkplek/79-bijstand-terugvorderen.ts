import {
  vervolgbesluitAangeboden,
  vervolgbesluitBekend,
  vervolgbesluitLeeg,
  vervolgbesluitNietBetaald,
  vervolgbesluitTeruggestuurd,
  vervolgbesluitVersturen,
} from '../../../apps/werkplek/src/voorbeelden/bijstandsvervolgbesluit.ts';
import { inkomensconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Het besluit na een toekenning voorbereiden, aanbieden en versturen (R-068 en R-070 van inkomen; V-I8, V-I18), door de consulent. De voorbeelden zijn die van
// de componenttests (`apps/werkplek/src/Bijstandvervolgbesluit.test.tsx`), met de brief uit het sjabloon van de API.

const LEZEN = 'GET /api/inkomen/aanvragen/IA-1/vervolgbesluit';
const ADRES = '/bijstand/aanvragen/IA-1/vervolgbesluit';

export const scherm: Scherm = {
  titel: 'Bijzondere bijstand terugvorderen',
  wie: inkomensconsulent,
  toestanden: [
    {
      naam: 'leeg',
      beschrijving: 'Terugvorderen gekozen, en aangeboden zonder bedrag en motivering',
      adres: ADRES,
      bff: { [LEZEN]: ok(vervolgbesluitLeeg) },
      async handeling(pagina) {
        await pagina.getByRole('radio', { name: 'De gemeente vordert terug' }).check();
        await pagina.getByRole('button', { name: 'Ter vaststelling aanbieden' }).click();
      },
      klaar: (pagina) => pagina.getByText('Schrijf waarom de gemeente dit besluit neemt.'),
    },
    {
      naam: 'aangeboden',
      beschrijving: 'Het besluit wacht op vaststellen, met de brief zoals ze wordt',
      adres: ADRES,
      bff: { [LEZEN]: ok(vervolgbesluitAangeboden) },
      klaar: (pagina) => pagina.getByRole('article'),
    },
    {
      naam: 'teruggestuurd',
      beschrijving: 'De besluitvormer stuurde het terug, met de reden',
      adres: ADRES,
      bff: { [LEZEN]: ok(vervolgbesluitTeruggestuurd) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Naar de motivering' }),
    },
    {
      naam: 'versturen',
      beschrijving: 'Vastgesteld: de brief afdrukken en de verzenddag vastleggen',
      adres: ADRES,
      bff: { [LEZEN]: ok(vervolgbesluitVersturen) },
      klaar: (pagina) => pagina.getByRole('form', { name: 'Verzending' }),
    },
    {
      naam: 'bekendgemaakt',
      beschrijving: 'Het besluit is bekend, en er is niets meer terug te vorderen; de brief is open te klappen',
      adres: ADRES,
      bff: { [LEZEN]: ok(vervolgbesluitBekend) },
      handeling: (pagina) => pagina.getByText('De brief met kenmerk B-2027-000019').click(),
      klaar: (pagina) => pagina.getByRole('article'),
    },
    {
      naam: 'niet-betaald',
      beschrijving: 'De inwoner heeft het geld van de toekenning nog niet',
      adres: ADRES,
      bff: { [LEZEN]: ok(vervolgbesluitNietBetaald) },
      klaar: (pagina) => pagina.getByText(/heeft het geld van de toekenning nog niet/),
    },
  ],
};
