import type { Page } from 'playwright';
import { teamnaam, uniekId } from '../../drivers/context.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// De teamwerkvoorraad (T1): een teamleider ziet de meldingen van de eigen teams, toegewezen of niet. Elk een eigen
// team, met een uniek ID per run; de teamleider ziet ook meldingen van eerdere runs en scenario's, dus de toestand
// wacht op een melding van deze run, niet op "de enige" (LES-0011). Leeg en een fout toetsen de componenttests
// (`apps/werkplek/src/TeamwerkvoorraadScherm.test.tsx`).
// Toewijzen (T2): het formulier onder de regel, twee weigeringen van de API bij het veld (zonder reden, en "anders"
// zonder toelichting; beslispunt D), en daarna toegewezen. Elke weigering schrijft een auditregel `herverdelen
// geweigerd` op een melding van deze run; de toewijzing ook, en die blijft: de melding is van deze run (LES-0011).

const TEAM_NOORD = 'Team Axe Noord';
const TEAM_WEST = 'Team Axe West';
const TOEGEWEZEN = 'T-team-toegewezen';
const NIET_TOEGEWEZEN = 'T-team-niet-toegewezen';
const BIJ_WEST = 'T-team-west';

const teamleider = TESTGEBRUIKERS.teamleider;
const consulent = TESTGEBRUIKERS.consulent;
const beide = TESTGEBRUIKERS['consulent en teamleider'];

/** Hoe het scherm deze melding noemt (R-051). */
const nummer = (melding: string, gemeente: string = teamleider.gemeente) => zaaknummerVan(gemeente, uniekId(melding));

/** Het formulier onder de regel van de melding die nog aan niemand is toegewezen. */
const toewijzen = (pagina: Page) => pagina.getByRole('form', { name: /^Melding [0-9-]+ toewijzen$/ });

/** Kiest de consulent op naam (de testgegevens geven elk teamlid zijn synthetische naam). */
async function kiesConsulent(pagina: Page): Promise<void> {
  const keuzelijst = toewijzen(pagina).getByRole('combobox', { name: 'Consulent' });
  const naam = (await keuzelijst.getByRole('option').allTextContents()).find((o) => o.startsWith(consulent.naam));
  if (!naam) throw new Error(`${consulent.naam} staat niet in de keuzelijst`);
  await keuzelijst.selectOption({ label: naam });
}

export const scherm: Scherm = {
  wie: 'teamleider',
  async testgegevens(beheer) {
    await beheer.teamBestaat(TEAM_NOORD, teamleider.gemeente);
    await beheer.wordtLid(teamleider.naam, TEAM_NOORD, 'teamleider');
    await beheer.wordtLid(consulent.naam, TEAM_NOORD, 'consulent');
    await beheer.legMeldingBijTeam(TOEGEWEZEN, '2026-11-02', TEAM_NOORD, consulent.naam);
    await beheer.legMeldingBijTeam(NIET_TOEGEWEZEN, '2026-10-12', TEAM_NOORD, null);

    await beheer.teamBestaat(TEAM_WEST, beide.gemeente);
    await beheer.wordtLid(beide.naam, TEAM_WEST, 'teamleider');
    await beheer.legMeldingBijTeam(BIJ_WEST, '2026-10-05', TEAM_WEST, null);
  },
  toestanden: [
    {
      naam: 'teamwerkvoorraad, toegewezen en niet toegewezen',
      async zet(pagina) {
        await pagina.goto(url(`/team?peildatum=${PEILDATUM}`));
        await pagina.getByRole('combobox', { name: 'Team', exact: true }).selectOption({ label: teamnaam(TEAM_NOORD) });
        const tabel = pagina.getByRole('table', { name: /^Teamwerkvoorraad/ });
        await tabel.getByRole('cell', { name: await nummer(TOEGEWEZEN), exact: true }).waitFor();
        await tabel.getByRole('cell', { name: await nummer(NIET_TOEGEWEZEN), exact: true }).waitFor();
        await pagina.getByText('Doel: termijnen bewaken.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'toewijzen: het formulier onder de regel',
      async zet(pagina) {
        await pagina
          .getByRole('button', { name: `Toewijzen melding ${await nummer(NIET_TOEGEWEZEN)}`, exact: true })
          .click();
        await toewijzen(pagina).getByRole('combobox', { name: 'Consulent' }).waitFor();
      },
    },
    {
      naam: 'toewijzen: zonder reden, de fout van de API bij het veld',
      async zet(pagina) {
        await kiesConsulent(pagina);
        await toewijzen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
        await toewijzen(pagina).getByText('Kies een reden.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'toewijzen: "anders" zonder toelichting, de fout bij de toelichting',
      async zet(pagina) {
        await toewijzen(pagina).getByRole('combobox', { name: 'Reden' }).selectOption({ label: 'Anders' });
        await toewijzen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
        await toewijzen(pagina).getByText('Bij de reden Anders is een toelichting nodig.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'toewijzen: toegewezen, de lijst opnieuw en naar wie',
      async zet(pagina) {
        await toewijzen(pagina)
          .getByRole('textbox', { name: 'Toelichting' })
          .fill('Synthetisch: toegewezen voor de toegankelijkheidscheck.');
        await toewijzen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
        await pagina
          .getByRole('status')
          .getByText(`Melding ${await nummer(NIET_TOEGEWEZEN)} is toegewezen aan ${consulent.naam}`)
          .waitFor();
      },
    },
    {
      naam: 'teamwerkvoorraad met beide lijsten in de kop',
      wie: 'consulent en teamleider',
      async zet(pagina) {
        await pagina.goto(url(`/team?peildatum=${PEILDATUM}`));
        await pagina.getByRole('combobox', { name: 'Team', exact: true }).selectOption({ label: teamnaam(TEAM_WEST) });
        await pagina
          .getByRole('table', { name: /^Teamwerkvoorraad/ })
          .getByRole('cell', { name: await nummer(BIJ_WEST, beide.gemeente), exact: true })
          .waitFor();
        await pagina
          .getByRole('navigation', { name: 'Werkplek' })
          .getByRole('link', { name: 'Mijn werkvoorraad', exact: true })
          .waitFor();
      },
    },
  ],
};
