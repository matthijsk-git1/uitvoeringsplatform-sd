import { uniekId } from '../../drivers/context.ts';
import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// De teamwerkvoorraad (T1): een teamleider ziet de meldingen van de eigen teams, toegewezen of niet. Elk een eigen
// team, met een uniek ID per run; de teamleider ziet ook meldingen van eerdere runs en scenario's, dus de toestand
// wacht op een melding van deze run, niet op "de enige" (LES-0011). Leeg en een fout toetsen de componenttests
// (`apps/werkplek/src/TeamwerkvoorraadScherm.test.tsx`).

const TEAM_NOORD = 'Team Axe Noord';
const TEAM_WEST = 'Team Axe West';
const TOEGEWEZEN = 'T-team-toegewezen';
const NIET_TOEGEWEZEN = 'T-team-niet-toegewezen';
const BIJ_WEST = 'T-team-west';

const teamleider = TESTGEBRUIKERS.teamleider;
const consulent = TESTGEBRUIKERS.consulent;
const beide = TESTGEBRUIKERS['consulent en teamleider'];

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
        const tabel = pagina.getByRole('table', { name: /^Teamwerkvoorraad/ });
        await tabel.getByRole('cell', { name: uniekId(TOEGEWEZEN), exact: true }).waitFor();
        await tabel.getByRole('cell', { name: uniekId(NIET_TOEGEWEZEN), exact: true }).waitFor();
        await pagina.getByText('Doel: termijnen bewaken.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'teamwerkvoorraad met beide lijsten in de kop',
      wie: 'consulent en teamleider',
      async zet(pagina) {
        await pagina.goto(url(`/team?peildatum=${PEILDATUM}`));
        await pagina
          .getByRole('table', { name: /^Teamwerkvoorraad/ })
          .getByRole('cell', { name: uniekId(BIJ_WEST), exact: true })
          .waitFor();
        await pagina
          .getByRole('navigation', { name: 'Werkplek' })
          .getByRole('link', { name: 'Mijn werkvoorraad', exact: true })
          .waitFor();
      },
    },
  ],
};
