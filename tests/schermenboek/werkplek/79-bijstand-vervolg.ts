import {
  eerstHetStuk,
  ingetrokken,
  nogNietsVeranderd,
  nogTeVersturen,
  stukBeoordelen,
  stukkenBeoordeeld,
  terugvorderen,
  teruggaveNagaan,
} from '../../../apps/werkplek/src/voorbeelden/bijstandsvervolg.ts';
import { inkomensconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Wat er na een toekenning van bijzondere bijstand bekend wordt (R-070 van inkomen; V-I8, V-I26), voor de consulent. De voorbeelden zijn die van de
// componenttests (`apps/werkplek/src/Bijstandvervolg.test.tsx`).

const LEZEN = 'GET /api/inkomen/aanvragen/IA-1/vervolg';
const ADRES = '/bijstand/aanvragen/IA-1/vervolg';

export const scherm: Scherm = {
  titel: 'Bijzondere bijstand na het besluit',
  wie: inkomensconsulent,
  toestanden: [
    {
      naam: 'niets-veranderd',
      beschrijving: 'Er is na de toekenning niets bekend geworden',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogNietsVeranderd) },
      klaar: (pagina) => pagina.getByText('Nog niets.'),
    },
    {
      naam: 'eerst-oppakken',
      beschrijving: 'De teamleider gaf het dossier aan een ander, en die pakte het nog niet op',
      adres: ADRES,
      bff: { [LEZEN]: ok({ ...nogNietsVeranderd, zaakkop: { ...nogNietsVeranderd.zaakkop, stand: 'toegewezen' } }) },
      klaar: (pagina) => pagina.getByText('Je hebt deze aanvraag nog niet opgepakt.'),
    },
    {
      naam: 'stuk-beoordelen',
      beschrijving: 'De inwoner stuurde na de toekenning een stuk: de consulent legt vast wat erin staat (V-I34)',
      adres: ADRES,
      bff: { [LEZEN]: ok(stukBeoordelen) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Vastleggen wat erin staat' }).click(),
      klaar: (pagina) => pagina.getByText(/^Uit dit stuk/),
    },
    {
      naam: 'stuk-zonder-gevolg',
      beschrijving:
        'Eerst het stuk, dan pas een besluit over terugvorderen; de consulent schrijft waarom het niets verandert',
      adres: ADRES,
      bff: { [LEZEN]: ok(eerstHetStuk) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Er verandert niets' }).click(),
      klaar: (pagina) => pagina.getByLabel('Waarom verandert er niets?'),
    },
    {
      naam: 'stuk-toevoegen',
      beschrijving: 'Beoordeelde stukken, en een stuk van de post toevoegen zonder bestand of soort',
      adres: ADRES,
      bff: { [LEZEN]: ok(stukkenBeoordeeld) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Stuk toevoegen' }).click();
        await pagina.getByRole('button', { name: 'Toevoegen', exact: true }).click();
      },
      klaar: (pagina) => pagina.getByText('Kies een bestand.'),
    },
    {
      naam: 'raadsbesluit',
      beschrijving: 'Een nieuw besluit van de Raad vastleggen: wat er ontbreekt staat bij de velden',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogNietsVeranderd) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Iets vastleggen' }).click();
        await pagina.getByRole('radio', { name: 'De Raad nam een nieuw besluit' }).check();
        await pagina.getByRole('button', { name: 'Vastleggen', exact: true }).click();
      },
      klaar: (pagina) => pagina.getByText('Vul het kenmerk in.'),
    },
    {
      naam: 'afhandelen',
      beschrijving: 'De eigen bijdrage is lager, en de consulent schrijft op wat hij naging',
      adres: ADRES,
      bff: { [LEZEN]: ok(teruggaveNagaan) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Afhandelen' }).click(),
      klaar: (pagina) => pagina.getByLabel('Wat heb je gedaan?'),
    },
    {
      naam: 'terugvorderen',
      beschrijving: 'De inwoner kreeg geld terug en de toevoeging is ingetrokken: eerst een besluit',
      adres: ADRES,
      bff: { [LEZEN]: ok(ingetrokken) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Besluit voorbereiden' }),
    },
    {
      naam: 'teruggave-verbeteren',
      beschrijving: 'Een teruggave die niet klopte verbeteren',
      adres: ADRES,
      bff: { [LEZEN]: ok(terugvorderen) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Iets vastleggen' }).click();
        await pagina.getByRole('radio', { name: 'De inwoner kreeg geld terug' }).check();
        await pagina.getByRole('radio', { name: /^Verbetering van/ }).check();
      },
      klaar: (pagina) => pagina.getByText(/toch niet, vul dan 0 in/),
    },
    {
      naam: 'nog-te-versturen',
      beschrijving: 'Het besluit over terugvorderen moet nog op de post',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogTeVersturen) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Naar het besluit' }),
    },
  ],
};
