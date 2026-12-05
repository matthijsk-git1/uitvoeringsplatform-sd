import type { Page } from 'playwright';
import { legVast, teamId, uniekId } from '../../drivers/context.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Werk overdragen (T3): de teamleider draagt het werk van een consulent in één keer over aan een andere consulent in
// hetzelfde team. Een eigen team met een unieke naam per run: Tara is ook teamleider van de teams van eerdere schermen,
// runs en scenario's (die heten vaak hetzelfde), dus de toestand kiest dit team en rekent niet op "het enige" team
// (LES-0011). Het team-ID komt van `teamId`, zoals in de testgegevens: alleen letters, cijfers en streepjes (migratie
// 0023), want het staat in het pad van de API. Fatima en Daan zijn er consulent; de meldingen van Fatima in dit team gaan naar Daan. Dat blijft,
// maar de meldingen en het team zijn van deze run. De weigeringen schrijven `overdragen geweigerd` op dit team.
// Daarna nog eens van Fatima naar Daan: Fatima heeft in dit team dan niets meer, dus "niets overgedragen".

const TEAM = uniekId('Axe-Overdragen');
const MELDINGEN = ['T-over-1', 'T-over-2'];

const teamleider = TESTGEBRUIKERS.teamleider;
const van = TESTGEBRUIKERS.consulent;
/** Een tweede consulent in dezelfde gemeente, uit de realm van Vlietdorp. */
const naar = { naam: 'Daan', gemeente: 'Vlietdorp' };

const formulier = (pagina: Page) => pagina.getByRole('form', { name: 'Werk overdragen' });
const keuzelijst = (pagina: Page, naam: string) => formulier(pagina).getByRole('combobox', { name: naam });

/** Kiest een consulent op naam (de testgegevens geven elk teamlid zijn synthetische naam). */
async function kiesConsulent(pagina: Page, veld: string, naam: string): Promise<void> {
  const lijst = keuzelijst(pagina, veld);
  const optie = (await lijst.getByRole('option').allTextContents()).find((o) => o.startsWith(naam));
  if (!optie) throw new Error(`${naam} staat niet in de keuzelijst ${veld}`);
  await lijst.selectOption({ label: optie });
}

const bevestig = (pagina: Page) => formulier(pagina).getByRole('button', { name: 'Overdragen' }).click();

export const scherm: Scherm = {
  wie: 'teamleider',
  async testgegevens(beheer) {
    legVast(naar.naam, naar.gemeente);
    await beheer.teamBestaat(TEAM, teamleider.gemeente);
    await beheer.wordtLid(teamleider.naam, TEAM, 'teamleider');
    await beheer.wordtLid(van.naam, TEAM, 'consulent');
    await beheer.wordtLid(naar.naam, TEAM, 'consulent');
    for (const melding of MELDINGEN) await beheer.legMeldingBijTeam(melding, '2026-11-02', TEAM, van.naam);
  },
  toestanden: [
    {
      naam: 'werk overdragen: het formulier',
      async zet(pagina) {
        await pagina.goto(url('/team/overdragen'));
        await keuzelijst(pagina, 'Team').selectOption(teamId(TEAM));
        await kiesConsulent(pagina, 'Van consulent', van.naam);
        await pagina.getByText('Doel: werk verdelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'werk overdragen: zonder reden, de fout van de API bij het veld',
      async zet(pagina) {
        await kiesConsulent(pagina, 'Naar consulent', naar.naam);
        await bevestig(pagina);
        await formulier(pagina).getByText('Kies een reden.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'werk overdragen: naar dezelfde consulent, de fout bij Naar consulent',
      async zet(pagina) {
        await kiesConsulent(pagina, 'Naar consulent', van.naam);
        await keuzelijst(pagina, 'Reden').selectOption({ label: 'Afwezig' });
        await bevestig(pagina);
        await formulier(pagina)
          .getByText('Het werk kan niet naar dezelfde consulent. Kies een andere.', { exact: true })
          .waitFor();
      },
    },
    {
      naam: 'werk overdragen: overgedragen, het aantal en de nummers',
      async zet(pagina) {
        await kiesConsulent(pagina, 'Naar consulent', naar.naam);
        await bevestig(pagina);
        await pagina.getByRole('status').getByText(`2 meldingen van ${van.naam}`, { exact: false }).waitFor();
      },
    },
    {
      naam: 'werk overdragen: niets overgedragen, de consulent heeft in het team niets meer',
      async zet(pagina) {
        await pagina.goto(url('/team/overdragen'));
        await keuzelijst(pagina, 'Team').selectOption(teamId(TEAM));
        await kiesConsulent(pagina, 'Van consulent', van.naam);
        await kiesConsulent(pagina, 'Naar consulent', naar.naam);
        await keuzelijst(pagina, 'Reden').selectOption({ label: 'Afwezig' });
        await bevestig(pagina);
        await pagina
          .getByRole('status')
          .getByText(/^Er is niets overgedragen: /)
          .waitFor();
      },
    },
  ],
};
