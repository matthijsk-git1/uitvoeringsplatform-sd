import { legVast, uniekId } from '../../drivers/context.ts';
import { vandaag } from '../../dsl/raadplegingen.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Een aanvraag intrekken (R-048; ADR-0045) op Besluit voorbereiden, met het doel `besluit voorbereiden`. Een eigen melding per run,
// met Kees als cliënt en een verstrekt verslag. Of de bevestiging een bericht is of een brief, hangt af van de instemming van de
// gedeelde testinwoner met het portaal (LES-0011); alleen in het tweede geval staat de brief op het scherm.

const MELDING = 'T-intrekken';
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
      naam: 'intrekken zonder invoer: een fout per veld',
      async zet(pagina) {
        await pagina.goto(url(`/meldingen/${uniekId(MELDING)}/besluit`));
        await pagina.getByRole('radio', { name: 'hulp bij het huishouden' }).check();
        await pagina.getByRole('radio', { name: 'Per post' }).check();
        await pagina.getByLabel('Dag van ontvangst').fill('2026-11-17');
        await pagina.getByRole('button', { name: 'Aanvraag registreren' }).click();
        await pagina.locator('summary', { hasText: 'Aanvraag intrekken' }).click();
        await pagina.getByRole('button', { name: 'Intrekken vastleggen' }).click();
        await pagina.getByText('Kies hoe de inwoner dit liet weten.').waitFor();
      },
    },
    {
      naam: 'intrekken: de vraag met het gevolg',
      async zet(pagina) {
        await pagina.getByLabel('Dag waarop de inwoner dit liet weten').fill(vandaag());
        await pagina.getByRole('radio', { name: 'Per telefoon' }).check();
        await pagina.getByRole('button', { name: 'Intrekken vastleggen' }).click();
        await pagina.getByRole('button', { name: 'Ja, de aanvraag is ingetrokken' }).waitFor();
      },
    },
    {
      naam: 'ingetrokken: de stand, en zonder instemming met het portaal de brief',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, de aanvraag is ingetrokken' }).click();
        await pagina
          .getByRole('region', { name: 'Stand' })
          .getByText(/^De aanvraag is ingetrokken op/)
          .waitFor();
        const openen = pagina.getByRole('button', { name: 'Brief openen' });
        if ((await openen.count()) === 0) return;
        await openen.click();
        await pagina.getByRole('article', { name: 'Uw aanvraag is ingetrokken' }).waitFor();
      },
    },
  ],
};
