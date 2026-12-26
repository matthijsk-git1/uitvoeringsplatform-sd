import type { Page } from 'playwright';
import { teamnaam } from '../../drivers/context.ts';
import { zetBijstandsaanvraagKlaarAlsTestgegeven } from '../../drivers/database/inkomenstestgegevens.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// Bijzondere bijstand in de werkplek (R-062 en R-072 van inkomen): Imke wijst een aanvraag van deze run toe aan Ivo, die haar opent en oppakt. Een
// eigen team met een unieke naam per run (LES-0011). Leeg en de weigeringen staan in de componenttests
// (`apps/werkplek/src/Bijstandschermen.test.tsx`) en het schermenboek. De doelbalk moet het doel van Inkomen noemen.

const TEAM = 'Team Axe Inkomen';
const { inkomensconsulent, inkomensteamleider } = TESTGEBRUIKERS;

/** Hoe het scherm de aanvraag noemt (R-051 van wmo-melding). */
let nummer = '';

const toewijzen = (pagina: Page) => pagina.getByRole('form', { name: `Aanvraag ${nummer} toewijzen` });
const oppakken = (pagina: Page) => pagina.getByRole('button', { name: `Oppakken aanvraag ${nummer}`, exact: true });

export const scherm: Scherm = {
  wie: 'inkomensteamleider',
  async testgegevens() {
    const aanvraag = await zetBijstandsaanvraagKlaarAlsTestgegeven(TEAM, inkomensteamleider.gemeente, {
      [inkomensteamleider.naam]: 'inkomensteamleider',
      [inkomensconsulent.naam]: 'inkomensconsulent',
    });
    nummer = await zaaknummerVan(inkomensteamleider.gemeente, aanvraag);
  },
  toestanden: [
    {
      naam: 'bijstand: de teamwerkvoorraad, nog niet toegewezen',
      async zet(pagina) {
        await pagina.goto(url('/bijstand/team'));
        await pagina
          .getByRole('table', { name: new RegExp(`^Aanvragen van ${teamnaam(TEAM)} `) })
          .getByRole('cell', { name: nummer, exact: true })
          .waitFor();
        await pagina.getByText('Doel: inkomen werk verdelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'bijstand toewijzen: het formulier, zonder consulent de fout van de API bij het veld',
      async zet(pagina) {
        await pagina.getByRole('button', { name: `Toewijzen aanvraag ${nummer}`, exact: true }).click();
        await toewijzen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
        await toewijzen(pagina).getByText('Kies een consulent.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'bijstand toewijzen: toegewezen, en naar wie',
      async zet(pagina) {
        await toewijzen(pagina)
          .getByRole('combobox', { name: 'Consulent' })
          .selectOption({ label: `${inkomensconsulent.naam} Synthetisch` });
        await toewijzen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
        await pagina
          .getByRole('status')
          .getByText(`Aanvraag ${nummer} is toegewezen aan ${inkomensconsulent.naam}`)
          .waitFor();
      },
    },
    {
      naam: 'bijstand: de werkvoorraad van de consulent',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        await pagina.goto(url('/bijstand'));
        await oppakken(pagina).waitFor();
        await pagina.getByText('Doel: bijstand beoordelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'bijstand: één aanvraag buiten de route, met een document, nog niet opgepakt',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        await pagina.getByRole('link', { name: nummer, exact: true }).click();
        await pagina.getByRole('heading', { level: 1, name: `Aanvraag ${nummer}` }).waitFor();
        await pagina.getByText('Deze aanvraag past niet in de route.', { exact: true }).waitFor();
        await pagina.getByRole('link', { name: 'Besluit van de Raad voor Rechtsbijstand', exact: true }).waitFor();
        await oppakken(pagina).waitFor();
      },
    },
    {
      naam: 'bijstand: opgepakt, in behandeling',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        await oppakken(pagina).click();
        await pagina.getByText('in behandeling', { exact: true }).waitFor();
        // De melding zelf krijgt de focus (AUD-056), dus niet een blok eromheen zoals `uitkomstInBeeld` verwacht.
        await pagina
          .locator('[role="status"]:focus')
          .getByText(/is opgepakt en staat nu in behandeling/)
          .waitFor();
      },
    },
  ],
};
