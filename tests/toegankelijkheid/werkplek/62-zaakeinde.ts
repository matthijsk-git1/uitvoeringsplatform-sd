import { legVast, uniekId } from '../../drivers/context.ts';
import { vandaag } from '../../dsl/raadplegingen.ts';
import { type Scherm, TESTGEBRUIKERS, uitkomstInBeeld, url } from './scherm.ts';

// Een zaak sluiten, weer openen en doorsturen (R-091 en R-092; ADR-0055), met het doel `besluit voorbereiden`. Een eigen melding per run, met Kees als
// cliënt en een verslag van meer dan zes weken oud. Ze eindigt doorgestuurd, zodat er niets open blijft. Of er een brief op het scherm staat, hangt af van de
// instemming van de gedeelde testinwoner met het portaal (LES-0011).

const MELDING = 'T-zaakeinde';
const { naam: consulent, gemeente } = TESTGEBRUIKERS.consulent;

export const scherm: Scherm = {
  wie: 'consulent',
  async testgegevens(beheer) {
    legVast('Kees', gemeente);
    await beheer.meldingVanInwoner(MELDING, 'Kees', consulent, { hulpvraag: true, afgerond: false });
    await beheer.verslagVerstrektOp(MELDING, '2026-11-12');
  },
  toestanden: [
    {
      naam: 'doorsturen en sluiten zonder invoer: een fout bij elke keuze',
      async zet(pagina) {
        await pagina.goto(url(`/meldingen/${uniekId(MELDING)}/einde`));
        await pagina.getByRole('button', { name: 'Zaak sluiten' }).click();
        await pagina.getByText('Kies waarom je de zaak sluit.').waitFor();
        await pagina.getByRole('button', { name: 'Doorsturen vastleggen' }).click();
        await pagina.getByText('Kies naar wie je doorstuurde.').waitFor();
      },
    },
    {
      naam: 'sluiten: de vraag met het gevolg',
      async zet(pagina) {
        await pagina.getByRole('radio', { name: 'De inwoner wil niet verder' }).check();
        await pagina.getByLabel('Dag waarop de inwoner dit liet weten').fill(vandaag());
        await pagina.getByRole('radio', { name: 'Per telefoon' }).check();
        await pagina.getByRole('button', { name: 'Zaak sluiten' }).click();
        await pagina.getByRole('button', { name: 'Ja, sluit de zaak' }).waitFor();
      },
    },
    {
      naam: 'gesloten, en zonder instemming met het portaal de brief',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, sluit de zaak' }).click();
        await uitkomstInBeeld(pagina, /^De zaak is gesloten\./);
        const openen = pagina.getByRole('button', { name: 'Brief openen' });
        if ((await openen.count()) === 0) return;
        await openen.click();
        await pagina.getByRole('article', { name: 'Uw zaak is gesloten' }).waitFor();
      },
    },
    {
      naam: 'de zaak zelf zegt dat ze gesloten is',
      async zet(pagina) {
        await pagina.goto(url(`/meldingen/${uniekId(MELDING)}`));
        await pagina.getByText(/^Deze zaak is gesloten op /).waitFor();
      },
    },
    {
      naam: 'weer openen: de vraag met het gevolg',
      async zet(pagina) {
        await pagina.getByRole('link', { name: 'Bekijk waarom, of open de zaak weer' }).click();
        await pagina.getByRole('button', { name: 'Zaak weer openen' }).click();
        await pagina.getByRole('button', { name: 'Ja, open de zaak' }).waitFor();
      },
    },
    {
      naam: 'weer open, met wat er eerder gebeurde',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, open de zaak' }).click();
        await uitkomstInBeeld(pagina, /^De zaak is weer open /);
      },
    },
    {
      naam: 'doorsturen: de vraag met het gevolg',
      async zet(pagina) {
        await pagina.getByRole('radio', { name: 'Een andere gemeente' }).check();
        await pagina.getByLabel('Naam van de gemeente of instantie').fill('Gemeente Duinrade (synthetisch)');
        await pagina.getByLabel('Dag waarop je doorstuurde').fill(vandaag());
        await pagina.getByLabel('Waarom stuurde je door?').fill('Synthetisch: u woont in die gemeente.');
        await pagina.getByRole('button', { name: 'Doorsturen vastleggen' }).click();
        await pagina.getByRole('button', { name: 'Ja, leg het doorsturen vast' }).waitFor();
      },
    },
    {
      naam: 'doorgestuurd: naar wie, wanneer en waarom',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, leg het doorsturen vast' }).click();
        await uitkomstInBeeld(pagina, /^Vastgelegd: de melding is doorgestuurd op /);
        await pagina.getByRole('region', { name: 'Doorgestuurd' }).waitFor();
      },
    },
  ],
};
