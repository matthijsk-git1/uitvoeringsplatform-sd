import type { Page } from 'playwright';
import { uniekId } from '../../drivers/context.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Teams en medewerkers (R-023, ADR-0035): Bram, de testbeheerder van Vlietdorp, maakt een team met een unieke naam per
// run (LES-0011), zoekt het op, maakt Fatima er op de eigen pagina consulent, beëindigt dat lidmaatschap weer met de wijzigingen eronder
// (AUD-075), en probeert op de lijst een team zonder naam. Zo
// blijft er geen lidmaatschap achter (de omgevingstest telt ze); het team blijft, met zijn geschiedenis. Fatima heeft
// een naam in `medewerker` door de testgegevens van de andere schermen (`wordtLid`); de keuzelijst zoekt op die naam.
// De wijzigingen schrijven via de trigger `toegang inrichten` met Bram als actor, net als de lijsten en de weigering:
// de doelbalk moet dat noemen.

const TEAM = uniekId('Axe-Beheer');
const consulent = TESTGEBRUIKERS.consulent;

async function kiesMedewerker(pagina: Page, naam: string): Promise<void> {
  const lijst = pagina
    .getByRole('form', { name: `Lid toevoegen aan ${TEAM}` })
    .getByRole('combobox', { name: 'Medewerker' });
  await lijst
    .getByRole('option', { name: `${naam} (` })
    .first()
    .waitFor({ state: 'attached' });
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
      },
    },
    {
      naam: 'beheer: een team gezocht',
      async zet(pagina) {
        await pagina.getByRole('searchbox', { name: 'Zoek een team' }).fill(TEAM.toUpperCase());
        await pagina.getByText(/^1 van de \d+ teams\.$/).waitFor();
      },
    },
    {
      naam: 'beheer: de pagina van het team, nog zonder leden',
      async zet(pagina) {
        await pagina.getByRole('table', { name: 'Teams' }).getByRole('link', { name: TEAM }).click();
        await pagina.getByRole('heading', { level: 1, name: TEAM }).waitFor();
        await pagina.getByRole('table', { name: `Laatste wijzigingen van ${TEAM}` }).waitFor();
        await pagina.getByText('Doel: toegang inrichten.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'beheer: een consulent lid gemaakt',
      async zet(pagina) {
        await kiesMedewerker(pagina, `${consulent.naam} Synthetisch`);
        const f = pagina.getByRole('form', { name: `Lid toevoegen aan ${TEAM}` });
        await f.getByRole('combobox', { name: 'Rol in het team' }).selectOption('consulent');
        await f.getByRole('button', { name: 'Lid toevoegen' }).click();
        await pagina.getByRole('status').getByText(`is consulent in ${TEAM}.`, { exact: false }).waitFor();
      },
    },
    {
      naam: 'beheer: de vraag voor het beëindigen',
      async zet(pagina) {
        await pagina
          .getByRole('button', {
            name: new RegExp(`^Lidmaatschap beëindigen van ${consulent.naam} Synthetisch \\(.*\\) als consulent in `),
          })
          .click();
        await pagina.getByRole('button', { name: 'Ja, beëindigen' }).waitFor();
      },
    },
    {
      naam: 'beheer: het lidmaatschap beëindigd',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, beëindigen' }).click();
        await pagina.getByRole('status').getByText(`is geen consulent meer in ${TEAM}.`, { exact: false }).waitFor();
      },
    },
    {
      naam: 'beheer: een team zonder naam, de weigering van de API',
      async zet(pagina) {
        await pagina.getByRole('link', { name: 'Terug naar teams en medewerkers' }).click();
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
