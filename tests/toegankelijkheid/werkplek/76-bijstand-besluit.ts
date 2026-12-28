import type { Page } from 'playwright';
import { dagInNederland } from '../../drivers/context.ts';
import { vraagOmStukkenAlsTestgegeven } from '../../drivers/database/inkomenstestgegevens.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { MOTIVERING, TOELICHTING, zetAanvraagInBehandeling } from '../bijstandsbesluit.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Het besluit over bijzondere bijstand in de werkplek (R-068 van inkomen, ADR-0047): Ivo beoordeelt een aanvraag met een nee en biedt een afwijzing aan, Ines
// stuurt haar eerst terug en stelt haar daarna vast, en Ivo legt vast dat de brief op de post ging. Kees koos niet voor berichten via het portaal. Een besluit
// met een berekening, een keuze over het drempelbedrag en een afwijking staan in het schermenboek en de componenttests (`apps/werkplek/src/Bijstandbesluit.test.tsx`
// en `Bijstandbesluiten.test.tsx`): rekenen kan pas vanaf 2027. De doelbalk moet het doel van Inkomen noemen.

let aanvraag = { id: '', nummer: '' };
/** Een tweede, waarbij een gevraagd stuk uitbleef (R-063). */
let zonderStuk = '';

const wie = 'inkomensconsulent';
const REDEN = 'Synthetische reden: schrijf ook wanneer u het bij de Raad navroeg.';
const aanbieden = (pagina: Page) => pagina.getByRole('button', { name: 'Ter vaststelling aanbieden' });
/** De melding zelf krijgt de focus (AUD-056). */
const melding = (pagina: Page, tekst: RegExp) => pagina.locator('[role="status"]:focus').getByText(tekst).waitFor();

export const scherm: Scherm = {
  wie: 'inkomensbesluitvormer',
  async testgegevens() {
    const id = await zetAanvraagInBehandeling(false);
    zonderStuk = await zetAanvraagInBehandeling(false);
    await vraagOmStukkenAlsTestgegeven('Vlietdorp', zonderStuk, ['bewijs van inkomen'], true);
    aanvraag = { id, nummer: await zaaknummerVan(TESTGEBRUIKERS.inkomensconsulent.gemeente, id) };
  },
  toestanden: [
    {
      naam: 'bijstand beoordelen: een nee, de beoordeling stopt',
      wie,
      async zet(pagina) {
        await pagina.goto(url(`/bijstand/aanvragen/${aanvraag.id}/beoordeling`));
        const vragen = pagina.getByRole('form', { name: 'De vragen van de beoordeling' });
        await vragen.getByRole('radio', { name: 'Nee' }).check();
        await vragen.getByLabel('Toelichting').fill(TOELICHTING);
        await vragen.getByRole('button', { name: 'Beoordeling opslaan' }).click();
        await melding(pagina, /^De beoordeling is opgeslagen als versie 1/);
      },
    },
    {
      naam: 'besluit over bijstand: aanbieden zonder motivering',
      wie,
      async zet(pagina) {
        await pagina.goto(url(`/bijstand/aanvragen/${aanvraag.id}/besluit`));
        await pagina.getByText('Doel: bijstand beoordelen.', { exact: true }).waitFor();
        await aanbieden(pagina).click();
        await pagina.locator('textarea[aria-invalid="true"]').waitFor();
      },
    },
    {
      naam: 'besluit over bijstand: aangeboden, met de brief',
      wie,
      async zet(pagina) {
        await pagina.getByLabel('Motivering').fill(MOTIVERING);
        await aanbieden(pagina).click();
        await melding(pagina, /^Het besluit is aangeboden/);
        await pagina.getByRole('article').waitFor();
      },
    },
    {
      naam: 'betaling bij een aanvraag: een rekeningnummer dat niet klopt',
      wie,
      async zet(pagina) {
        await pagina.getByRole('link', { name: 'Betaling', exact: true }).click();
        await pagina.getByLabel('Rekeningnummer (IBAN)').fill('NL21 INGB 0001 2345 67');
        await pagina.getByRole('button', { name: 'Vastleggen', exact: true }).click();
        await pagina.locator('input[aria-invalid="true"]').waitFor();
      },
    },
    {
      naam: 'bijstand na het besluit: zonder toekenning is er niets vast te leggen',
      wie,
      async zet(pagina) {
        await pagina.goto(url(`/bijstand/aanvragen/${aanvraag.id}/vervolg`));
        await pagina.getByRole('heading', { name: 'Niets vast te leggen' }).waitFor();
      },
    },
    {
      naam: 'bijstand terugvorderen: zonder toekenning is er geen besluit',
      wie,
      async zet(pagina) {
        await pagina.goto(url(`/bijstand/aanvragen/${aanvraag.id}/vervolgbesluit`));
        await pagina.getByRole('heading', { name: 'Nu geen besluit' }).waitFor();
      },
    },
    {
      naam: 'dossier bijzondere bijstand: wat het sluiten tegenhoudt',
      wie,
      async zet(pagina) {
        await pagina.goto(url(`/bijstand/aanvragen/${aanvraag.id}/dossier`));
        await pagina.getByText('Sluiten kan nog niet:').waitFor();
      },
    },
    {
      naam: 'gesloten dossier bijzondere bijstand zoeken: niets gevonden',
      wie,
      async zet(pagina) {
        await pagina.goto(url('/bijstand'));
        // Een open dossier: dat staat in de lijst, dus het zoeken vindt het niet.
        await pagina.getByLabel('Zaaknummer van het gesloten dossier').fill(aanvraag.nummer);
        await pagina.getByRole('button', { name: 'Zoeken' }).click();
        await pagina.getByText(/^Er is voor jou geen gesloten dossier/).waitFor();
      },
    },
    {
      naam: 'besluiten over bijstand: wat op vaststellen wacht',
      async zet(pagina) {
        await pagina.goto(url('/'));
        await pagina.getByRole('link', { name: aanvraag.nummer, exact: true }).waitFor();
      },
    },
    {
      naam: 'besluit over bijstand vaststellen: de brief en waar ze op rust',
      async zet(pagina) {
        await pagina.getByRole('link', { name: aanvraag.nummer, exact: true }).click();
        await pagina.getByRole('article').waitFor();
        await pagina.getByText('Doel: inkomensbesluit nemen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'besluit over bijstand terugsturen: zonder reden',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Terugsturen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Terugsturen naar de consulent' }).click();
        await pagina.getByText('Schrijf wat er aan het besluit mankeert.').waitFor();
      },
    },
    {
      naam: 'besluit over bijstand terugsturen: teruggestuurd',
      async zet(pagina) {
        await pagina.getByLabel('Wat moet de consulent aanpassen?').fill(REDEN);
        await pagina.getByRole('button', { name: 'Terugsturen naar de consulent' }).click();
        await melding(pagina, /^Het besluit is teruggestuurd/);
      },
    },
    {
      naam: 'besluit over bijstand: teruggestuurd, met de reden',
      wie,
      async zet(pagina) {
        await pagina.goto(url(`/bijstand/aanvragen/${aanvraag.id}/besluit`));
        await pagina.getByText(REDEN).waitFor();
      },
    },
    {
      naam: 'besluit over bijstand: opnieuw aangeboden',
      wie,
      async zet(pagina) {
        await pagina.getByLabel('Motivering').fill(`${MOTIVERING} Wij vroegen dit vandaag bij de Raad na.`);
        await aanbieden(pagina).click();
        await melding(pagina, /^Het besluit is aangeboden/);
      },
    },
    {
      naam: 'besluit over bijstand vaststellen: de bevestiging',
      async zet(pagina) {
        await pagina.goto(url(`/bijstand/besluiten/${aanvraag.id}`));
        await pagina.getByRole('button', { name: 'Vaststellen', exact: true }).click();
        await pagina.getByRole('heading', { name: 'Het besluit vaststellen?' }).waitFor();
      },
    },
    {
      naam: 'besluit over bijstand vastgesteld, nog niet verstuurd',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, vaststellen' }).click();
        await melding(pagina, /^Het besluit is vastgesteld op /);
      },
    },
    {
      naam: 'besluit over bijstand versturen: zonder dag',
      wie,
      async zet(pagina) {
        await pagina.goto(url(`/bijstand/aanvragen/${aanvraag.id}/besluit`));
        await pagina.getByRole('button', { name: 'Brief afdrukken' }).waitFor();
        await pagina.getByRole('button', { name: 'Verzending vastleggen' }).click();
        await pagina
          .getByLabel('Dag waarop de brief is verstuurd')
          .and(pagina.locator('[aria-invalid="true"]'))
          .waitFor();
      },
    },
    {
      naam: 'besluit over bijstand versturen: de bevestiging',
      wie,
      async zet(pagina) {
        await pagina.getByLabel('Dag waarop de brief is verstuurd').fill(dagInNederland());
        await pagina.getByRole('button', { name: 'Verzending vastleggen' }).click();
        await pagina.getByRole('heading', { name: 'Is het besluit verstuurd?' }).waitFor();
      },
    },
    {
      naam: 'besluit over bijstand bekendgemaakt per post',
      wie,
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, het besluit is verstuurd' }).click();
        await melding(pagina, /^Vastgelegd: het besluit is verstuurd op /);
      },
    },
    {
      naam: 'besluit over bijstand: de dag van verzending verbeteren, zonder dag',
      wie,
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Dag van verzending verbeteren' }).click();
        await pagina.getByRole('button', { name: 'Dag verbeteren', exact: true }).click();
        await pagina
          .getByLabel('Dag waarop de brief echt is verstuurd')
          .and(pagina.locator('[aria-invalid="true"]'))
          .waitFor();
      },
    },
    {
      naam: 'besluit over bijstand: een andere dag van verzending, de bevestiging',
      wie,
      async zet(pagina) {
        // Er is hier geen dag die de API aanneemt: het besluit is van vandaag. Het scherm vraagt eerst na wat er gebeurt.
        await pagina.getByLabel('Dag waarop de brief echt is verstuurd').fill('2026-01-05');
        await pagina.getByLabel('Waar blijkt dat uit?').fill('Synthetisch: de verzendlijst.');
        await pagina.getByRole('button', { name: 'Dag verbeteren', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ja, verbeter de dag' }).waitFor();
      },
    },
    {
      naam: 'besluit over bijstand: een gevraagd stuk bleef uit, nog niets gekozen',
      wie,
      async zet(pagina) {
        await pagina.goto(url(`/bijstand/aanvragen/${zonderStuk}/besluit`));
        await pagina.getByRole('group', { name: 'Gevraagde stukken kwamen niet' }).waitFor();
      },
    },
    {
      naam: 'besluit over bijstand: niet behandelen aangeboden',
      wie,
      async zet(pagina) {
        await pagina.getByRole('checkbox', { name: 'De gemeente behandelt deze aanvraag niet' }).check();
        await pagina.getByLabel('Motivering').fill(MOTIVERING);
        await aanbieden(pagina).click();
        await melding(pagina, /^Het besluit is aangeboden/);
        await pagina.getByRole('article').waitFor();
      },
    },
    {
      naam: 'besluit over bijstand vaststellen: niet behandelen',
      async zet(pagina) {
        await pagina.goto(url(`/bijstand/besluiten/${zonderStuk}`));
        await pagina.getByText('Niet behandelen: bewijs van inkomen ontbreekt').waitFor();
      },
    },
  ],
};
