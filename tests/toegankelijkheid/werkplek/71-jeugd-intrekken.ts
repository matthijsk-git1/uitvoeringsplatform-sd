import {
  geefJeugdaanvraagAanAlsTestgegeven,
  trekJeugdaanvraagInAlsTestgegeven,
  zetJeugdaanvraagKlaarAlsTestgegeven,
} from '../../drivers/database/testgegevens-via-de-database.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Een aanvraag jeugdhulp intrekken (R-049 van jeugd; ADR-0045, aanvulling Jeugd), met een eigen aanvraag en een eigen team per run
// (LES-0011). Vastleggen doet de check niet: het kind en de ouder hebben geen BSN, dus de gezagsbron kent ze niet. De ingetrokken
// aanvraag komt daarom als testgegeven; de brief staat in het schermenboek.

const TEAM = 'Team Axe Intrekken';
const { naam: consulent, gemeente } = TESTGEBRUIKERS.jeugdconsulent;
let aanvraag = '';

export const scherm: Scherm = {
  wie: 'jeugdconsulent',
  async testgegevens() {
    aanvraag = await zetJeugdaanvraagKlaarAlsTestgegeven(
      TEAM,
      gemeente,
      { [consulent]: 'jeugdconsulent' },
      'JA-intrekken',
    );
    await geefJeugdaanvraagAanAlsTestgegeven(aanvraag, gemeente, consulent);
  },
  toestanden: [
    {
      naam: 'jeugd intrekken zonder invoer: een fout per veld',
      async zet(pagina) {
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}`));
        await pagina
          .getByRole('button', { name: `Oppakken aanvraag ${await zaaknummerVan(gemeente, aanvraag)}`, exact: true })
          .click();
        await pagina.locator('summary', { hasText: 'Aanvraag intrekken' }).click();
        await pagina.getByRole('button', { name: 'Intrekken vastleggen', exact: true }).click();
        await pagina.getByText('Kies hoe de ouder dit liet weten.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd intrekken: de vraag met het gevolg',
      async zet(pagina) {
        await pagina.getByLabel('Dag waarop de ouder dit liet weten', { exact: true }).fill('2026-11-09');
        await pagina.getByRole('radio', { name: 'Per telefoon', exact: true }).check();
        await pagina.getByRole('button', { name: 'Intrekken vastleggen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ja, de aanvraag is ingetrokken', exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: een ingetrokken aanvraag, met het gesloten dossier',
      async zet(pagina) {
        await trekJeugdaanvraagInAlsTestgegeven(aanvraag, gemeente);
        await pagina.reload();
        await pagina.getByRole('heading', { name: 'Aanvraag ingetrokken', exact: true }).waitFor();
      },
    },
  ],
};
