import type { Page } from 'playwright';
import { TESTINWONERS } from '../../../apps/api/src/personen/adapters/testinwoners.ts';
import { inkomensconsulent, inkomensteamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { gevondenAanvrager } from '../../../apps/werkplek/src/voorbeelden/papierenaanvraag.ts';
import { papierformulier } from '../../../apps/werkplek/src/voorbeelden/papierformulier.ts';
import { ok, type Scherm } from '../scherm.ts';

// Een aanvraag voor bijzondere bijstand op papier aannemen (R-097 van inkomen; V-I39): de aanvrager opzoeken, vergelijken en de brief overnemen. De voorbeelden
// zijn die van de componenttests. Het BSN staat in geen enkele afbeelding: na het opzoeken is het veld weg.

const ADRES = '/bijstand/papieren-aanvraag';
const OPZOEKEN = 'POST /api/inkomen/aanvragers/opzoeken';
const AANNEMEN = 'POST /api/inkomen/papieren-aanvragen';
const bff = {
  [OPZOEKEN]: ok(gevondenAanvrager),
  'GET /api/inkomen/papieren-aanvragen/formulier/2027-02-08': ok(papierformulier),
  [AANNEMEN]: { status: 201, lichaam: { id: 'IA-9', zaaknummer: '2027-000031' } },
};
const geweigerd = (reden: string) => ({ status: 422, lichaam: { statusCode: 422, message: 'Geweigerd', reden } });

const formulier = (pagina: Page) => pagina.getByRole('form', { name: 'De brief overnemen' });
const kies = (pagina: Page, vraag: string | RegExp, antwoord: string) =>
  formulier(pagina).getByRole('group', { name: vraag }).getByRole('radio', { name: antwoord }).check();

async function zoekOp(pagina: Page): Promise<void> {
  await pagina.getByLabel('BSN van de aanvrager').fill(TESTINWONERS.kees.bsn);
  await pagina.getByRole('button', { name: 'Opzoeken' }).click();
}
async function naarDeBrief(pagina: Page): Promise<void> {
  await zoekOp(pagina);
  await pagina.getByRole('button', { name: 'Ja, dit klopt' }).click();
}
async function metDag(pagina: Page): Promise<void> {
  await naarDeBrief(pagina);
  await pagina
    .getByLabel('Scan van de brief')
    .setInputFiles({ name: 'brief.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 synthetisch') });
  await kies(pagina, 'Hoe kwam de brief binnen?', 'Per post');
  await pagina.getByLabel('Dag waarop de gemeente de brief ontving').fill('2027-02-08');
  await formulier(pagina).getByRole('group', { name: 'Met wie woont de inwoner?' }).waitFor();
}
/** Van het kantoor van de advocaat, met het inkomen en zonder de rest. */
async function vulIn(pagina: Page): Promise<void> {
  await metDag(pagina);
  await kies(pagina, 'Met wie woont de inwoner?', 'Woont alleen');
  await kies(pagina, /^Wat was het inkomen in /, 'Dit staat in de brief');
  await pagina.getByLabel(/^Netto inkomen in /).fill('1448,05');
  await kies(pagina, 'Hoeveel vermogen heeft de inwoner?', 'Dit staat niet in de brief');
  await kies(pagina, 'Noemt de brief het rekeningnummer van de inwoner?', 'Nee');
  await kies(pagina, 'Wie stuurde de brief?', 'Het kantoor van de advocaat');
  await pagina.getByLabel('Naam van het kantoor').fill('Voorbeeld Advocaten (synthetisch)');
  await kies(pagina, 'Vraagt het kantoor om het geld zelf te krijgen?', 'Nee');
}
const verstuur = (pagina: Page) => pagina.getByRole('button', { name: 'Aanvraag aannemen' }).click();

export const scherm: Scherm = {
  titel: 'Aanvraag op papier aannemen',
  wie: inkomensconsulent,
  toestanden: [
    {
      naam: 'leeg',
      beschrijving: 'De eerste stap: het BSN uit de brief overtypen',
      adres: ADRES,
      klaar: (pagina) => pagina.getByLabel('BSN van de aanvrager'),
    },
    {
      naam: 'teamleider',
      beschrijving: 'Hetzelfde scherm voor de teamleider, met het doel dat bij die rol hoort',
      adres: ADRES,
      wie: inkomensteamleider,
      klaar: (pagina) => pagina.getByLabel('BSN van de aanvrager'),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'De gemeente kent dit BSN niet, of de inwoner woont ergens anders',
      adres: ADRES,
      bff: { [OPZOEKEN]: geweigerd('bsn onbekend') },
      handeling: zoekOp,
      klaar: (pagina) => pagina.getByText(/^Bij dit BSN is niemand gevonden/),
    },
    {
      naam: 'vergelijken',
      beschrijving: 'Wat de BRP zegt, om met de brief te vergelijken; het BSN staat er niet meer',
      adres: ADRES,
      bff,
      handeling: zoekOp,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, dit klopt' }),
    },
    {
      naam: 'zonder-dag',
      beschrijving: 'De brief overnemen: eerst de scan, hoe ze binnenkwam en de dag; zonder die drie verstuurd',
      adres: ADRES,
      bff,
      async handeling(pagina) {
        await naarDeBrief(pagina);
        await verstuur(pagina);
      },
      klaar: (pagina) => pagina.getByText('Kies hoe de brief binnenkwam.'),
    },
    {
      naam: 'vragen',
      beschrijving: 'Met de dag komen de vragen; er is niets vooraf gekozen, en bij elke vraag kan "niet in de brief"',
      adres: ADRES,
      bff,
      handeling: metDag,
      klaar: (pagina) => pagina.getByRole('group', { name: 'Wie stuurde de brief?' }),
    },
    {
      naam: 'ingevuld',
      beschrijving: 'Een brief van het kantoor van de advocaat, met het inkomen en zonder vermogen en rekeningnummer',
      adres: ADRES,
      bff,
      handeling: vulIn,
      klaar: (pagina) => pagina.getByLabel('Naam van het kantoor'),
    },
    {
      naam: 'aangenomen',
      beschrijving: 'Aangenomen, met het zaaknummer; het scherm staat klaar voor de volgende brief',
      adres: ADRES,
      bff,
      async handeling(pagina) {
        await vulIn(pagina);
        await verstuur(pagina);
      },
      klaar: (pagina) => pagina.getByText(/^De aanvraag is aangenomen met zaaknummer 2027-000031\./),
    },
    {
      naam: 'onzeker',
      beschrijving: 'Er kwam geen duidelijk antwoord: nog een keer aannemen geeft geen tweede aanvraag',
      adres: ADRES,
      bff: { ...bff, [AANNEMEN]: { status: 502 } },
      async handeling(pagina) {
        await vulIn(pagina);
        await verstuur(pagina);
      },
      klaar: (pagina) => pagina.getByText(/Is ze er al, dan komt er geen tweede/),
    },
  ],
};
