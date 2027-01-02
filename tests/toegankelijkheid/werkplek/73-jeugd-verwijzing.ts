import type { Page } from 'playwright';
import { BeheerJeugdtestgegevensViaDeDatabase } from '../../drivers/database/jeugdtestgegevens.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { vandaag } from '../../dsl/raadplegingen.ts';
import { type Scherm, TESTGEBRUIKERS, url, zoekZaak } from './scherm.ts';

// Een zaak na een verwijzing door een arts (R-110 tot en met R-114 van jeugd, ADR-0058), van het verzoek van de nagebootste aanbieder tot de twee
// brieven. Met Esmee, Edwina en Ewald uit de testset van RvIG (B-030), want zonder BSN is er geen gezag op te vragen. De ketenverzender loopt
// naast de check. Het gezag dat niet vaststaat, een blokkade en de weigeringen staan in het schermenboek en de componenttests.

const { jeugdconsulent, jeugdteamleider } = TESTGEBRUIKERS;
const { gemeente } = jeugdteamleider;
const WACHT_OP_DE_ZAAK_MS = 30_000;
let aanvraag = '';
let nummer = '';
let zonderZaak = '';

const overzicht = async (pagina: Page) => {
  await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}`));
  await pagina.getByRole('heading', { level: 1, name: `Aanvraag ${nummer}` }).waitFor();
};
const toets = (pagina: Page) => pagina.getByRole('form', { name: 'Toets van de verwijzing', exact: true });
const besluit = (pagina: Page) => pagina.getByRole('form', { name: 'Besluit', exact: true });

export const scherm: Scherm = {
  wie: 'jeugdconsulent',
  async testgegevens() {
    const beheer = new BeheerJeugdtestgegevensViaDeDatabase();
    await beheer.zetJeugdteam(gemeente, jeugdteamleider.naam, [jeugdconsulent.naam]);
    await beheer.laatDeGezagsbronZeggen('Esmee', {
      soort: 'gezamenlijk ouderlijk gezag',
      gezagsdragers: ['Edwina', 'Ewald'],
    });
    const referentie = await beheer.stuurVerzoekVanEenAanbieder(gemeente, 'Esmee');
    zonderZaak = await beheer.stuurVerzoekVanEenAanbieder(gemeente, 'onbekend');
    const zaak = await beheer.wachtOpDeZaakVan(gemeente, referentie, WACHT_OP_DE_ZAAK_MS);
    if (zaak === null) throw new Error('Van het verzoek van de aanbieder kwam geen zaak');
    await beheer.wachtOpDeZaakVan(gemeente, zonderZaak, WACHT_OP_DE_ZAAK_MS);
    await beheer.wijsToe(gemeente, zaak, jeugdconsulent.naam);
    aanvraag = zaak;
    nummer = await zaaknummerVan(gemeente, zaak);
  },
  toestanden: [
    {
      naam: 'jeugd na een verwijzing: de teamlijst, met de verzoeken zonder zaak',
      wie: 'jeugdteamleider',
      async zet(pagina) {
        await pagina.goto(url('/jeugd/team'));
        await zoekZaak(pagina, nummer);
        await pagina.getByRole('row').filter({ hasText: nummer }).getByText('na een verwijzing').waitFor();
        await pagina.getByRole('row').filter({ hasText: zonderZaak }).waitFor();
      },
    },
    {
      naam: 'jeugd na een verwijzing: de zaak, opgepakt, met wat de aanbieder vroeg',
      async zet(pagina) {
        await overzicht(pagina);
        await pagina.getByRole('button', { name: `Oppakken aanvraag ${nummer}`, exact: true }).click();
        await pagina.getByText('in behandeling', { exact: true }).waitFor();
        await pagina.getByRole('link', { name: 'Naar de toets', exact: true }).first().waitFor();
      },
    },
    {
      naam: 'jeugd na een verwijzing: de toets, met een antwoord dat het besluit tegenhoudt',
      async zet(pagina) {
        await pagina.getByRole('link', { name: 'Naar de toets', exact: true }).first().click();
        const kies = (vraag: RegExp, antwoord: string) =>
          toets(pagina).getByRole('group', { name: vraag }).getByRole('radio', { name: antwoord, exact: true }).check();
        await kies(/^Waar heeft het kind zijn woonplaats/, 'In deze gemeente');
        await kies(/^Waarop rust dat/, 'Het woonadres van het kind');
        await kies(/^Is er een verwijzing van een arts/, 'Ja');
        await kies(/^Past het verzoek binnen het contract/, 'Nee');
      },
    },
    {
      naam: 'jeugd na een verwijzing: de toets opgeslagen',
      async zet(pagina) {
        await toets(pagina)
          .getByRole('group', { name: /^Past het verzoek binnen het contract/ })
          .getByRole('radio', { name: 'Ja', exact: true })
          .check();
        await toets(pagina).getByRole('button', { name: 'Toets opslaan', exact: true }).click();
        await pagina.getByText(/^De toets is opgeslagen als versie 1\./).waitFor();
      },
    },
    {
      naam: 'jeugd na een verwijzing: het gezag opgevraagd, met beide ouders',
      async zet(pagina) {
        await overzicht(pagina);
        await pagina.getByRole('button', { name: 'Gezag opvragen', exact: true }).click();
        await pagina.getByText(/^Het gezag is vastgesteld\./).waitFor();
      },
    },
    {
      naam: 'jeugd na een verwijzing: het besluit, met wat de aanbieder vroeg al ingevuld, aangeboden',
      async zet(pagina) {
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}/besluit`));
        await besluit(pagina).getByLabel('Motivering', { exact: true }).fill('Synthetische motivering.');
        await besluit(pagina).getByRole('button', { name: 'Concept opslaan', exact: true }).click();
        await pagina.getByText('Het concept is opgeslagen als versie 1.', { exact: true }).waitFor();
        await besluit(pagina).getByRole('button', { name: 'Aanbieden om vast te stellen', exact: true }).click();
        await pagina.getByText(/^Het besluit is aangeboden\. Een ander stelt het vast/).waitFor();
      },
    },
    {
      naam: 'jeugd na een verwijzing: het besluit vaststellen, met de vraag',
      wie: 'jeugdbesluitvormer',
      async zet(pagina) {
        await pagina.goto(url(`/jeugd/besluiten/${aanvraag}`));
        await pagina.getByRole('button', { name: 'Vaststellen', exact: true }).click();
        await pagina.getByRole('button', { name: /^Ja, vaststellen/ }).waitFor();
      },
    },
    {
      naam: 'jeugd na een verwijzing: het besluit vastgesteld',
      wie: 'jeugdbesluitvormer',
      async zet(pagina) {
        await pagina.getByRole('button', { name: /^Ja, vaststellen/ }).click();
        await pagina
          .getByRole('status')
          .getByText(/vastgesteld/)
          .first()
          .waitFor();
      },
    },
    {
      naam: 'jeugd na een verwijzing: één brief geopend, de andere nog niet',
      async zet(pagina) {
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}/besluit`));
        await pagina.getByRole('button', { name: /^Brief openen aan Edwina / }).click();
        await pagina.getByRole('article', { name: 'Besluit over jeugdhulp voor uw kind', exact: true }).waitFor();
        await pagina.getByText('Dit kan als je de brief aan elke ouder met gezag hebt geopend.').waitFor();
      },
    },
    {
      naam: 'jeugd na een verwijzing: beide brieven geopend, en de vraag over de dag van versturen',
      async zet(pagina) {
        await pagina.getByRole('button', { name: /^Brief openen aan Ewald / }).click();
        const verzending = pagina.getByRole('form', { name: 'Verzending', exact: true });
        await verzending.locator('input').first().fill(vandaag());
        await verzending.getByRole('button', { name: 'Verzending vastleggen', exact: true }).click();
        await pagina.getByRole('button', { name: /^Ja, .* verstuurd$/ }).waitFor();
      },
    },
  ],
};
