import type { Page } from 'playwright';
import { jeugdteamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { tweeOvergedragen } from '../../../apps/werkplek/src/voorbeelden/jeugd-overdragen.ts';
import { mijnJeugdteams } from '../../../apps/werkplek/src/voorbeelden/mijn-jeugdteams.ts';
import { ok, type Scherm } from '../scherm.ts';

// Werk overdragen bij Jeugd (R-041 van jeugd, AUD-069): hetzelfde scherm als bij de Wmo (`47-overdragen.ts`), met aanvragen. Hier alleen
// wat er anders uitziet; de weigeringen zijn dezelfde.

const TEAMS = 'GET /api/jeugd/mijn-teams';
const OVERDRAGEN = 'POST /api/jeugd/teams/jeugd/overdragen';
const ADRES = '/jeugd/team/overdragen';

const keuzelijst = (pagina: Page, naam: string) =>
  pagina.getByRole('form', { name: 'Werk overdragen' }).getByRole('combobox', { name: naam });

async function vulIn(pagina: Page): Promise<void> {
  await keuzelijst(pagina, 'Van consulent').selectOption('J-1');
  await keuzelijst(pagina, 'Naar consulent').selectOption('J-2');
  await keuzelijst(pagina, 'Reden').selectOption('afwezig');
}

export const scherm: Scherm = {
  titel: 'Jeugd: werk overdragen',
  wie: jeugdteamleider,
  toestanden: [
    {
      naam: 'ingevuld',
      beschrijving: 'Van Jasmijn naar Jelle, met de reden Afwezig, en wat er daarna met de aanvragen gebeurt',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnJeugdteams) },
      handeling: vulIn,
      klaar: (pagina) => keuzelijst(pagina, 'Reden'),
    },
    {
      naam: 'overgedragen',
      beschrijving: 'Overgedragen: hoeveel aanvragen, van wie, naar wie en hun nummers; het formulier leeg',
      adres: ADRES,
      bff: { [TEAMS]: ok(mijnJeugdteams), [OVERDRAGEN]: ok(tweeOvergedragen) },
      handeling: async (pagina) => {
        await vulIn(pagina);
        await pagina.getByRole('button', { name: 'Overdragen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/zijn overgedragen aan Jelle Synthetisch/),
    },
  ],
};
