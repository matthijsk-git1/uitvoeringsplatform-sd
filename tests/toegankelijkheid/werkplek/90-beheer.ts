import type { Page } from 'playwright';
import { uniekId } from '../../drivers/context.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Teams en medewerkers (R-023, ADR-0035): Bram, de testbeheerder van Vlietdorp, maakt een team met een unieke naam per
// run (LES-0011), maakt Fatima er consulent, beëindigt dat lidmaatschap weer, en probeert een team zonder naam. Zo
// blijft er geen lidmaatschap achter (de omgevingstest telt ze); het team blijft, met zijn geschiedenis. Fatima heeft
// een naam in `medewerker` door de testgegevens van de andere schermen (`wordtLid`); de keuzelijst zoekt op die naam.
// De wijzigingen schrijven via de trigger `toegang inrichten` met Bram als actor, net als de lijsten en de weigering:
// de doelbalk moet dat noemen.

const TEAM = uniekId('Axe-Beheer');
const consulent = TESTGEBRUIKERS.consulent;

const teamkaart = (pagina: Page) => pagina.getByRole('region', { name: TEAM });

async function kiesMedewerker(pagina: Page, naam: string): Promise<void> {
  const lijst = teamkaart(pagina)
    .getByRole('form', { name: `Lid toevoegen aan ${TEAM}` })
    .getByRole('combobox', { name: 'Medewerker' });
  const optie = (await lijst.getByRole('option').allTextContents()).find((o) => o.startsWith(`${naam} `));
  if (!optie) throw new Error(`${naam} staat niet in de keuzelijst Medewerker`);
  await lijst.selectOption({ label: optie });
}

export const scherm: Scherm = {
  wie: 'beheerder',
  toestanden: [
    {
      naam: 'beheer: de teams en medewerkers',
      async zet(pagina) {
        await pagina.goto(url('/beheer'));
        await pagina.getByRole('form', { name: 'Team aanmaken' }).waitFor();
        await pagina.getByText('Doel: toegang inrichten.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'beheer: een team aangemaakt',
      async zet(pagina) {
        const f = pagina.getByRole('form', { name: 'Team aanmaken' });
        await f.getByRole('textbox', { name: 'Naam van het nieuwe team' }).fill(TEAM);
        await f.getByRole('button', { name: 'Team aanmaken' }).click();
        await pagina.getByRole('status').getByText(`${TEAM} is aangemaakt, nog zonder leden.`).waitFor();
        await teamkaart(pagina).waitFor();
      },
    },
    {
      naam: 'beheer: een consulent lid gemaakt',
      async zet(pagina) {
        await kiesMedewerker(pagina, `${consulent.naam} Synthetisch`);
        const f = teamkaart(pagina).getByRole('form', { name: `Lid toevoegen aan ${TEAM}` });
        await f.getByRole('combobox', { name: 'Rol in het team' }).selectOption('consulent');
        await f.getByRole('button', { name: 'Lid toevoegen' }).click();
        await pagina.getByRole('status').getByText(`is consulent in ${TEAM}.`, { exact: false }).waitFor();
      },
    },
    {
      naam: 'beheer: de vraag voor het beëindigen',
      async zet(pagina) {
        await teamkaart(pagina)
          .getByRole('button', {
            name: new RegExp(`^Lidmaatschap beëindigen van ${consulent.naam} Synthetisch \\(.*\\) als consulent in `),
          })
          .click();
        await teamkaart(pagina).getByRole('button', { name: 'Ja, beëindigen' }).waitFor();
      },
    },
    {
      naam: 'beheer: het lidmaatschap beëindigd',
      async zet(pagina) {
        await teamkaart(pagina).getByRole('button', { name: 'Ja, beëindigen' }).click();
        await pagina.getByRole('status').getByText(`is geen consulent meer in ${TEAM}.`, { exact: false }).waitFor();
      },
    },
    {
      naam: 'beheer: een team zonder naam, de weigering van de API',
      async zet(pagina) {
        await pagina
          .getByRole('form', { name: 'Team aanmaken' })
          .getByRole('button', { name: 'Team aanmaken' })
          .click();
        await pagina
          .getByRole('alert')
          .getByText(/Vul een naam in van 1 tot 200 tekens/)
          .waitFor();
      },
    },
  ],
};
