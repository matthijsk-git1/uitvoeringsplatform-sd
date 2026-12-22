import type { Page } from 'playwright';
import { teamnaam } from '../../drivers/context.ts';
import { zetJeugdaanvraagKlaarAlsTestgegeven } from '../../drivers/database/testgegevens-via-de-database.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// De werkplek van Jeugd (R-041 van jeugd): Joost wijst een aanvraag van deze run toe aan Jasmijn, zij opent haar en pakt
// haar op. Een eigen Jeugdteam met een unieke naam per run (LES-0011). Leeg en de weigeringen staan in de componenttests
// (`apps/werkplek/src/Jeugdschermen.test.tsx`) en het schermenboek. De doelbalk moet het doel van Jeugd noemen.

const TEAM = 'Team Axe Jeugd';
const { jeugdconsulent, jeugdteamleider } = TESTGEBRUIKERS;
let aanvraag = '';

const toewijzen = (pagina: Page) => pagina.getByRole('form', { name: `Aanvraag ${aanvraag} toewijzen` });
const oppakken = (pagina: Page) => pagina.getByRole('button', { name: `Oppakken aanvraag ${aanvraag}`, exact: true });

export const scherm: Scherm = {
  wie: 'jeugdteamleider',
  async testgegevens() {
    aanvraag = await zetJeugdaanvraagKlaarAlsTestgegeven(TEAM, jeugdteamleider.gemeente, {
      [jeugdteamleider.naam]: 'jeugdteamleider',
      [jeugdconsulent.naam]: 'jeugdconsulent',
    });
  },
  toestanden: [
    {
      naam: 'jeugd: de teamwerkvoorraad, nog niet toegewezen',
      async zet(pagina) {
        await pagina.goto(url('/jeugd/team'));
        await pagina
          .getByRole('table', { name: new RegExp(`^Aanvragen van ${teamnaam(TEAM)} `) })
          .getByRole('cell', { name: aanvraag, exact: true })
          .waitFor();
        await pagina.getByText('Doel: jeugd werk verdelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd toewijzen: het formulier, zonder consulent de fout van de API bij het veld',
      async zet(pagina) {
        await pagina.getByRole('button', { name: `Toewijzen aanvraag ${aanvraag}`, exact: true }).click();
        await toewijzen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
        await toewijzen(pagina).getByText('Kies een consulent.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd toewijzen: toegewezen, en naar wie',
      async zet(pagina) {
        await toewijzen(pagina)
          .getByRole('combobox', { name: 'Consulent' })
          .selectOption({ label: `${jeugdconsulent.naam} Synthetisch` });
        await toewijzen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
        await pagina
          .getByRole('status')
          .getByText(`Aanvraag ${aanvraag} is toegewezen aan ${jeugdconsulent.naam}`)
          .waitFor();
      },
    },
    {
      naam: 'jeugd: de werkvoorraad van de consulent',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.goto(url('/jeugd'));
        await oppakken(pagina).waitFor();
        await pagina.getByText('Doel: jeugdhulp beoordelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: één aanvraag, nog niet opgepakt',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('link', { name: aanvraag, exact: true }).click();
        await pagina.getByRole('heading', { level: 1, name: `Aanvraag ${aanvraag}` }).waitFor();
        await oppakken(pagina).waitFor();
      },
    },
    {
      naam: 'jeugd: opgepakt, in behandeling',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await oppakken(pagina).click();
        await pagina.getByText('in behandeling', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: een aanvraag die niet van deze medewerker is',
      wie: 'jeugdteamleider',
      async zet(pagina) {
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}`));
        await pagina
          .getByRole('alert')
          .getByText(/niet gevonden of niet aan jou toegewezen/)
          .waitFor();
      },
    },
  ],
};
