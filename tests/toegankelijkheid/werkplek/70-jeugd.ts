import type { Page } from 'playwright';
import { teamnaam } from '../../drivers/context.ts';
import { zetJeugdaanvraagKlaarAlsTestgegeven } from '../../drivers/database/testgegevens-via-de-database.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// De werkplek van Jeugd (R-041 van jeugd): Joost wijst een aanvraag van deze run toe aan Jasmijn, die haar opent, oppakt en
// behandelt: de andere ouder, een blokkade, de beoordeling en een document (R-039, R-040, R-042). Een eigen Jeugdteam met een unieke naam per run (LES-0011). Leeg en de weigeringen staan in de componenttests
// (`apps/werkplek/src/Jeugdschermen.test.tsx`) en het schermenboek. De doelbalk moet het doel van Jeugd noemen.

const TEAM = 'Team Axe Jeugd';
const ANDERE_OUDER = 'Uitkomst over de andere ouder vastleggen';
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
      naam: 'jeugd: de uitkomst over de andere ouder, zonder keuze de fout van de API bij het veld',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('button', { name: ANDERE_OUDER, exact: true }).click();
        await pagina.getByRole('button', { name: 'Vastleggen', exact: true }).click();
        await pagina.getByText('Kies een uitkomst.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: niet bereikt vastgelegd, met de taak',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('radio', { name: 'Niet bereikt', exact: true }).check();
        await pagina.getByLabel('Dag van het contact', { exact: true }).fill('2026-11-03');
        await pagina.getByRole('radio', { name: 'Telefoon', exact: true }).check();
        await pagina.getByRole('button', { name: 'Vastleggen', exact: true }).click();
        await pagina.getByText('Niet bereikt (telefoon)', { exact: true }).waitFor();
        await pagina.getByRole('region', { name: 'Taken' }).waitFor();
      },
    },
    {
      naam: 'jeugd: de ouder blokkeren, het formulier',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ouder blokkeren', exact: true }).click();
        await pagina.getByRole('form', { name: 'Ouder blokkeren' }).waitFor();
      },
    },
    {
      naam: 'jeugd: de ouder geblokkeerd',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('radio', { name: 'Uitspraak nog niet in de bron', exact: true }).check();
        await pagina.getByRole('button', { name: 'Blokkeren', exact: true }).click();
        await pagina.getByRole('button', { name: 'Blokkade opheffen', exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: de beoordeling, onvolledig opgeslagen',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('link', { name: 'Beoordeling', exact: true }).click();
        await pagina.getByRole('textbox', { name: 'Hulpvraag', exact: true }).fill('Synthetische hulpvraag.');
        await pagina.getByRole('button', { name: 'Beoordeling opslaan', exact: true }).click();
        await pagina.getByText('De beoordeling is opgeslagen als versie 1.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: de documenten, toevoegen zonder bestand en soort',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('link', { name: 'Terug naar de aanvraag', exact: true }).click();
        await pagina.getByRole('link', { name: 'Documenten', exact: true }).click();
        await pagina.getByRole('button', { name: 'Document toevoegen', exact: true }).click();
        await pagina.getByText('Kies de soort.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: een document toegevoegd, en de vraag bij het vrijgeven',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByLabel('Bestand', { exact: true }).setInputFiles({
          name: 'synthetisch.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from('%PDF-1.4 synthetisch document voor de toegankelijkheidscheck'),
        });
        await pagina.getByRole('radio', { name: 'Informatie van school', exact: true }).check();
        await pagina.getByRole('button', { name: 'Document toevoegen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Vrijgeven: 1. Informatie van school', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ja, vrijgeven', exact: true }).waitFor();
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
