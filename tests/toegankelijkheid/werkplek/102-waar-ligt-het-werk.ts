import { idVanTeam, teamnaam, uniekId } from '../../drivers/context.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Waar ligt het werk (R-083, ADR-0053): het tabblad met de aantallen per stap, de zaken in één stap, een stap waar niets meer ligt en een
// team van een ander. Een eigen team per run, zodat andere zaken in dezelfde omgeving niet meetellen (LES-0011).

const TEAM = 'Team Axe Stappen';
const VAN_EEN_ANDER = 'Team Axe Stappen Ander';
const IN_ONDERZOEK = 'T-stap-onderzoek';
const NOG_TOEWIJZEN = 'T-stap-toewijzen';

const { teamleider, consulent } = TESTGEBRUIKERS;

export const scherm: Scherm = {
  wie: 'teamleider',
  async testgegevens(beheer) {
    await beheer.teamBestaat(TEAM, teamleider.gemeente);
    await beheer.teamBestaat(VAN_EEN_ANDER, teamleider.gemeente);
    await beheer.wordtLid(teamleider.naam, TEAM, 'teamleider');
    await beheer.wordtLid(consulent.naam, TEAM, 'consulent');
    await beheer.legMeldingBijTeam(IN_ONDERZOEK, '2026-10-12', TEAM, consulent.naam);
    await beheer.legMeldingBijTeam(NOG_TOEWIJZEN, '2026-11-13', TEAM, null);
  },
  toestanden: [
    {
      naam: 'waar ligt het werk: aantallen per stap',
      async zet(pagina) {
        await pagina.goto(url(`/team/waar-ligt-het-werk?peildatum=${PEILDATUM}`));
        const tabel = pagina.getByRole('table', { name: teamnaam(TEAM), exact: true });
        await tabel.getByRole('link', { name: /^Onderzoek/ }).waitFor();
        await pagina.getByText('Doel: termijnen bewaken.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'waar ligt het werk: de zaken in een stap',
      async zet(pagina) {
        await pagina
          .getByRole('table', { name: teamnaam(TEAM), exact: true })
          .getByRole('link', { name: /^Onderzoek/ })
          .click();
        await pagina
          .getByRole('table', { name: /^Zaken in deze stap/ })
          .getByText(await zaaknummerVan(teamleider.gemeente, uniekId(IN_ONDERZOEK)), { exact: true })
          .waitFor();
        await pagina.getByText('Doel: termijnen bewaken.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'waar ligt het werk: een stap waar niets meer ligt',
      async zet(pagina) {
        await pagina.goto(url(`/team/waar-ligt-het-werk/${idVanTeam(TEAM)}/toetsen?peildatum=${PEILDATUM}`));
        await pagina.getByText('Er liggen geen zaken meer in deze stap.').waitFor();
      },
    },
    {
      naam: 'waar ligt het werk: een team van een ander',
      async zet(pagina) {
        await pagina.goto(url(`/team/waar-ligt-het-werk/${idVanTeam(VAN_EEN_ANDER)}/onderzoek?peildatum=${PEILDATUM}`));
        await pagina
          .getByRole('alert')
          .getByText(/^Deze stap is niet gevonden/)
          .waitFor();
      },
    },
  ],
};
