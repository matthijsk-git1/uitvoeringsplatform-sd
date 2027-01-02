import {
  geefJeugdaanvraagAanAlsTestgegeven,
  zetJeugdaanvraagKlaarAlsTestgegeven,
} from '../../drivers/database/testgegevens-via-de-database.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { vandaag } from '../../dsl/raadplegingen.ts';
import { type Scherm, TESTGEBRUIKERS, uitkomstInBeeld, url } from './scherm.ts';

// Een zaak over jeugdhulp sluiten, weer openen en doorsturen (R-095 en R-096 van jeugd; ADR-0055), met een eigen aanvraag en een eigen team per run
// (LES-0011). Sluiten gaat hier na een overlijden: daarvoor vraagt het systeem niet naar het gezag. Het doorsturen zelf legt de check niet vast: het kind en
// de ouder hebben geen BSN, dus de gezagsbron kent ze niet. De zaak eindigt gesloten, zodat er niets open blijft.

const TEAM = 'Team Axe Zaakeinde';
const { naam: consulent, gemeente } = TESTGEBRUIKERS.jeugdconsulent;
let aanvraag = '';

export const scherm: Scherm = {
  wie: 'jeugdconsulent',
  async testgegevens() {
    aanvraag = await zetJeugdaanvraagKlaarAlsTestgegeven(
      TEAM,
      gemeente,
      { [consulent]: 'jeugdconsulent' },
      'JA-zaakeinde',
    );
    await geefJeugdaanvraagAanAlsTestgegeven(aanvraag, gemeente, consulent);
  },
  toestanden: [
    {
      naam: 'jeugd doorsturen en sluiten zonder invoer: een fout bij elke keuze',
      async zet(pagina) {
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}`));
        await pagina
          .getByRole('button', { name: `Oppakken aanvraag ${await zaaknummerVan(gemeente, aanvraag)}`, exact: true })
          .click();
        await pagina.locator('summary', { hasText: 'Aanvraag intrekken' }).waitFor();
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}/einde`));
        await pagina.getByRole('button', { name: 'Zaak sluiten' }).click();
        await pagina.getByText('Kies waarom je de zaak sluit.').waitFor();
        await pagina.getByRole('button', { name: 'Doorsturen vastleggen' }).click();
        await pagina.getByText('Kies naar wie je doorstuurde.').waitFor();
      },
    },
    {
      naam: 'jeugd doorsturen: de vraag met het gevolg',
      async zet(pagina) {
        await pagina.getByRole('radio', { name: 'Een andere instantie' }).check();
        await pagina.getByLabel('Naam van de gemeente of instantie').fill('Synthetische instantie');
        await pagina.getByLabel('Dag waarop je doorstuurde').fill(vandaag());
        await pagina.getByLabel('Waarom stuurde je door?').fill('Synthetisch: die instantie gaat erover.');
        await pagina.getByRole('button', { name: 'Doorsturen vastleggen' }).click();
        await pagina.getByRole('button', { name: 'Ja, leg het doorsturen vast' }).waitFor();
      },
    },
    {
      naam: 'jeugd sluiten: de vraag met het gevolg',
      async zet(pagina) {
        await pagina.reload();
        await pagina.getByRole('radio', { name: 'Het kind is overleden' }).check();
        await pagina.getByRole('button', { name: 'Zaak sluiten' }).click();
        await pagina.getByRole('button', { name: 'Ja, sluit de zaak' }).waitFor();
      },
    },
    {
      naam: 'jeugd: de zaak is gesloten',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, sluit de zaak' }).click();
        await uitkomstInBeeld(pagina, /^De zaak is gesloten\./);
      },
    },
    {
      naam: 'jeugd: de aanvraag zelf zegt dat de zaak gesloten is',
      async zet(pagina) {
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}`));
        await pagina.getByRole('link', { name: 'Bekijk waarom, of open de zaak weer' }).waitFor();
      },
    },
    {
      naam: 'jeugd: de gesloten zaken bij de werkvoorraad',
      async zet(pagina) {
        await pagina.goto(url('/jeugd'));
        await pagina.getByRole('button', { name: 'Gesloten zaken tonen' }).click();
        await pagina.getByRole('table', { name: /^Zaken die zonder besluit zijn gesloten/ }).waitFor();
      },
    },
    {
      naam: 'jeugd weer openen: de vraag met het gevolg',
      async zet(pagina) {
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}/einde`));
        await pagina.getByRole('button', { name: 'Zaak weer openen' }).click();
        await pagina.getByRole('button', { name: 'Ja, open de zaak' }).waitFor();
      },
    },
  ],
};
