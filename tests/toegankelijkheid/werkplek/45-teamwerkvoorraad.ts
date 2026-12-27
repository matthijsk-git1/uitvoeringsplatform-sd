import type { Locator, Page } from 'playwright';
import { legVast, teamnaam, uniekId } from '../../drivers/context.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// De teamwerkvoorraad (T1): een teamleider ziet de meldingen van de eigen teams, toegewezen of niet. Elk een eigen
// team, met een uniek ID per run; de teamleider ziet ook meldingen van eerdere runs en scenario's, dus de toestand
// wacht op een melding van deze run, niet op "de enige" (LES-0011). Leeg en een fout toetsen de componenttests
// (`apps/werkplek/src/TeamwerkvoorraadScherm.test.tsx`).
// Toewijzen (T2): het formulier onder de regel zonder reden (R-010), een weigering van de API bij het veld, en daarna
// toegewezen. Herverdelen vraagt wel een reden: twee weigeringen (zonder reden, en "anders" zonder toelichting; beslispunt
// D). Elke weigering schrijft een auditregel `herverdelen geweigerd` op een melding van deze run; de toewijzing ook, en
// die blijft: de melding is van deze run (LES-0011).

const TEAM_NOORD = 'Team Axe Noord';
const TEAM_WEST = 'Team Axe West';
const TOEGEWEZEN = 'T-team-toegewezen';
const NIET_TOEGEWEZEN = 'T-team-niet-toegewezen';
const BIJ_WEST = 'T-team-west';

const teamleider = TESTGEBRUIKERS.teamleider;
const consulent = TESTGEBRUIKERS.consulent;
const beide = TESTGEBRUIKERS['consulent en teamleider'];
/** Een tweede consulent in dezelfde gemeente, uit de realm van Vlietdorp. */
const collega = { naam: 'Daan', gemeente: 'Vlietdorp' };

/** Hoe het scherm deze melding noemt (R-051). */
const nummer = (melding: string, gemeente: string = teamleider.gemeente) => zaaknummerVan(gemeente, uniekId(melding));

/** Het formulier onder de regel van de melding die nog aan niemand is toegewezen. */
const toewijzen = (pagina: Page) => pagina.getByRole('form', { name: /^Melding [0-9-]+ toewijzen$/ });

/** Het formulier onder de regel van de melding die al bij een consulent ligt. */
const herverdelen = (pagina: Page) => pagina.getByRole('form', { name: /^Melding [0-9-]+ herverdelen$/ });

/** Filtert op een team; achter de naam staat het aantal meldingen. */
async function kiesTeam(pagina: Page, team: string): Promise<void> {
  const keuzelijst = pagina.getByRole('combobox', { name: 'Team', exact: true });
  const optie = keuzelijst.getByRole('option').filter({ hasText: teamnaam(team) });
  await optie.waitFor({ state: 'attached' });
  await keuzelijst.selectOption((await optie.getAttribute('value')) ?? '');
}

/** Kiest een consulent op naam (de testgegevens geven elk teamlid zijn synthetische naam). */
async function kiesConsulent(formulier: Locator, naam: string): Promise<void> {
  const keuzelijst = formulier.getByRole('combobox', { name: 'Consulent' });
  const optie = (await keuzelijst.getByRole('option').allTextContents()).find((o) => o.startsWith(naam));
  if (!optie) throw new Error(`${naam} staat niet in de keuzelijst`);
  await keuzelijst.selectOption({ label: optie });
}

export const scherm: Scherm = {
  wie: 'teamleider',
  async testgegevens(beheer) {
    await beheer.teamBestaat(TEAM_NOORD, teamleider.gemeente);
    await beheer.wordtLid(teamleider.naam, TEAM_NOORD, 'teamleider');
    await beheer.wordtLid(consulent.naam, TEAM_NOORD, 'consulent');
    legVast(collega.naam, collega.gemeente);
    await beheer.wordtLid(collega.naam, TEAM_NOORD, 'consulent');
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
        await kiesTeam(pagina, TEAM_NOORD);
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
      naam: 'toewijzen: zonder consulent, de fout van de API bij het veld',
      async zet(pagina) {
        await toewijzen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
        await toewijzen(pagina).getByText('Kies een consulent.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'toewijzen: toegewezen, de lijst opnieuw en naar wie',
      async zet(pagina) {
        await kiesConsulent(toewijzen(pagina), consulent.naam);
        await toewijzen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
        await pagina
          .getByRole('status')
          .getByText(`Melding ${await nummer(NIET_TOEGEWEZEN)} is toegewezen aan ${consulent.naam}`)
          .waitFor();
      },
    },
    {
      naam: 'herverdelen: zonder reden, de fout van de API bij het veld',
      async zet(pagina) {
        await pagina
          .getByRole('button', { name: `Herverdelen melding ${await nummer(TOEGEWEZEN)}`, exact: true })
          .click();
        await kiesConsulent(herverdelen(pagina), collega.naam);
        await herverdelen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
        await herverdelen(pagina).getByText('Kies een reden.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'herverdelen: "anders" zonder toelichting, de fout bij de toelichting',
      async zet(pagina) {
        await herverdelen(pagina).getByRole('combobox', { name: 'Reden' }).selectOption({ label: 'Anders' });
        await herverdelen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
        await herverdelen(pagina).getByText('Bij de reden Anders is een toelichting nodig.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'teamwerkvoorraad met beide lijsten in de kop',
      wie: 'consulent en teamleider',
      async zet(pagina) {
        await pagina.goto(url(`/team?peildatum=${PEILDATUM}`));
        await kiesTeam(pagina, TEAM_WEST);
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
