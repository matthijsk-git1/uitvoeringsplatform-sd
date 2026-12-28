import { randomInt } from 'node:crypto';
import type { Page } from 'playwright';
import { teamId, uniekId } from '../../drivers/context.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Afwezigheid (R-009, AUD-069): de teamleider legt de afwezigheid van een consulent vast, opent het formulier voor de laatste dag en
// verwijdert haar weer. Een eigen team met een unieke naam per run, zoals bij werk overdragen. De periode ligt ver weg en op een
// willekeurige dag: Fatima is ook van de scenario's (LES-0011), en een afgebroken run laat zo niets achter dat een volgende raakt.

const TEAM = uniekId('Axe-Afwezigheid');
const DAG = `${randomInt(2060, 2099)}-${String(randomInt(1, 13)).padStart(2, '0')}-${String(randomInt(1, 29)).padStart(2, '0')}`;

const teamleider = TESTGEBRUIKERS.teamleider;
const consulent = TESTGEBRUIKERS.consulent;

const formulier = (pagina: Page) => pagina.getByRole('form', { name: 'Afwezigheid vastleggen' });
const knop = (pagina: Page, naam: RegExp | string) => pagina.getByRole('button', { name: naam });

export const scherm: Scherm = {
  wie: 'teamleider',
  async testgegevens(beheer) {
    await beheer.teamBestaat(TEAM, teamleider.gemeente);
    await beheer.wordtLid(teamleider.naam, TEAM, 'teamleider');
    await beheer.wordtLid(consulent.naam, TEAM, 'consulent');
  },
  toestanden: [
    {
      naam: 'afwezigheid: niets ingevuld, de fout van de API bij het veld',
      async zet(pagina) {
        await pagina.goto(url('/team/afwezigheid'));
        await pagina.getByRole('combobox', { name: 'Team' }).selectOption(teamId(TEAM));
        await pagina.getByText('Doel: werk verdelen.', { exact: true }).waitFor();
        await formulier(pagina).getByRole('button', { name: 'Vastleggen' }).click();
        await formulier(pagina).getByText('Kies een consulent.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'afwezigheid: vastgelegd, met de lijst',
      async zet(pagina) {
        const keuzelijst = formulier(pagina).getByRole('combobox', { name: 'Consulent' });
        const optie = (await keuzelijst.getByRole('option').allTextContents()).find((o) =>
          o.startsWith(consulent.naam),
        );
        if (!optie) throw new Error(`${consulent.naam} staat niet in de keuzelijst`);
        await keuzelijst.selectOption({ label: optie });
        await formulier(pagina).getByLabel('Eerste dag').fill(DAG);
        await formulier(pagina).getByLabel('Laatste dag').fill(DAG);
        await formulier(pagina).getByRole('button', { name: 'Vastleggen' }).click();
        await pagina
          .getByRole('status')
          .getByText(/is afwezig van .* tot en met/)
          .waitFor();
        await pagina.getByRole('table').waitFor();
      },
    },
    {
      naam: 'afwezigheid: de laatste dag wijzigen',
      async zet(pagina) {
        await knop(pagina, new RegExp(`^Laatste dag wijzigen van ${consulent.naam}`)).click();
        await knop(pagina, 'Opslaan').waitFor();
      },
    },
    {
      naam: 'afwezigheid: verwijderen, met de vraag vooraf',
      async zet(pagina) {
        await knop(pagina, new RegExp(`^Verwijderen: ${consulent.naam}`)).click();
        await knop(pagina, 'Ja, verwijderen').waitFor();
      },
    },
    {
      naam: 'afwezigheid: verwijderd, en niemand afwezig',
      async zet(pagina) {
        await knop(pagina, 'Ja, verwijderen').click();
        await pagina
          .getByRole('status')
          .getByText(/is verwijderd\.$/)
          .waitFor();
        await pagina.getByText('Er is nu niemand afwezig, en er staat niets gepland.').waitFor();
      },
    },
  ],
};
