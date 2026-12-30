import type { Page } from 'playwright';
import { dagInNederland, teamnaam } from '../../drivers/context.ts';
import { zetBijstandsaanvragenKlaarAlsTestgegeven } from '../../drivers/database/inkomenstestgegevens.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { type Scherm, TESTGEBRUIKERS, url, zoekZaak } from './scherm.ts';

// Bijzondere bijstand in de werkplek (R-062 tot en met R-067 en R-072 van inkomen): Imke wijst een aanvraag van deze run toe aan Ivo, die haar opent en
// oppakt. Een tweede aanvraag past in de route: die beoordeelt hij, hij rekent, en hij vraagt om stukken. Rekenen geeft hier altijd "niet gerekend": de
// aanvraag is van vóór de eerste rekenregels (2027). Hoe een uitkomst eruitziet, staat in het schermenboek en de componenttests. Een eigen team met een unieke naam per run (LES-0011). Leeg en de weigeringen staan in de componenttests
// (`apps/werkplek/src/Bijstandschermen.test.tsx` en `Bijstandbeoordeling.test.tsx`) en het schermenboek. De doelbalk moet het doel van Inkomen noemen.

const TEAM = 'Team Axe Inkomen';
const { inkomensconsulent, inkomensteamleider } = TESTGEBRUIKERS;

/** Hoe het scherm de aanvraag noemt (R-051 van wmo-melding). */
let nummer = '';
/** De aanvraag in de route: om te beoordelen. */
let tweede = { id: '', nummer: '' };

const toewijzen = (pagina: Page) => pagina.getByRole('form', { name: `Aanvraag ${nummer} toewijzen` });
const vragen = (pagina: Page) => pagina.getByRole('form', { name: 'De vragen van de beoordeling' });
const raad = (pagina: Page) => pagina.getByRole('form', { name: 'Besluit van de Raad overnemen' });
const stukken = (pagina: Page) => pagina.getByRole('form', { name: 'Om stukken vragen' });
/** De melding zelf krijgt de focus (AUD-056), dus niet een blok eromheen zoals `uitkomstInBeeld` verwacht. */
const melding = (pagina: Page, tekst: RegExp) => pagina.locator('[role="status"]:focus').getByText(tekst).waitFor();
const oppakken = (pagina: Page) => pagina.getByRole('button', { name: `Oppakken aanvraag ${nummer}`, exact: true });

export const scherm: Scherm = {
  wie: 'inkomensteamleider',
  async testgegevens() {
    const { buitenDeRoute, inDeRoute } = await zetBijstandsaanvragenKlaarAlsTestgegeven(
      TEAM,
      inkomensteamleider.gemeente,
      {
        [inkomensteamleider.naam]: 'inkomensteamleider',
        [inkomensconsulent.naam]: 'inkomensconsulent',
      },
    );
    nummer = await zaaknummerVan(inkomensteamleider.gemeente, buitenDeRoute);
    tweede = { id: inDeRoute, nummer: await zaaknummerVan(inkomensteamleider.gemeente, inDeRoute) };
  },
  toestanden: [
    {
      naam: 'bijstand: de teamwerkvoorraad, nog niet toegewezen',
      async zet(pagina) {
        await pagina.goto(url('/bijstand/team'));
        await zoekZaak(pagina, nummer);
        await pagina
          .getByRole('table', { name: /^Teamwerkvoorraad bijzondere bijstand/ })
          .getByText(nummer, { exact: true })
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
      naam: 'bijstand: waar ligt het werk, de aantallen per stap',
      async zet(pagina) {
        await pagina.goto(url('/bijstand/team/waar-ligt-het-werk'));
        const tabel = pagina.getByRole('table', { name: teamnaam(TEAM), exact: true });
        await tabel.getByRole('link', { name: /^Besluit voorbereiden/ }).waitFor();
        await pagina.getByText('Doel: inkomen werk verdelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'bijstand: waar ligt het werk, de aanvragen in een stap',
      async zet(pagina) {
        await pagina
          .getByRole('table', { name: teamnaam(TEAM), exact: true })
          .getByRole('link', { name: /^Besluit voorbereiden/ })
          .click();
        await pagina
          .getByRole('table', { name: /^Zaken in deze stap/ })
          .getByText(nummer, { exact: true })
          .waitFor();
        await pagina.getByText('Doel: inkomen werk verdelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'bijstand: de werkvoorraad van de consulent',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        await pagina.goto(url('/bijstand'));
        await zoekZaak(pagina, nummer);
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
        await pagina.getByText('Aandacht: deze aanvraag past niet in de route.').waitFor();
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
        await melding(pagina, /is opgepakt en staat nu in behandeling/);
      },
    },
    {
      naam: 'bijstand: de tweede aanvraag toegewezen',
      async zet(pagina) {
        await pagina.goto(url('/bijstand/team'));
        await zoekZaak(pagina, tweede.nummer);
        await pagina.getByRole('button', { name: `Toewijzen aanvraag ${tweede.nummer}`, exact: true }).click();
        const formulier = pagina.getByRole('form', { name: `Aanvraag ${tweede.nummer} toewijzen` });
        await formulier
          .getByRole('combobox', { name: 'Consulent' })
          .selectOption({ label: `${inkomensconsulent.naam} Synthetisch` });
        await formulier.getByRole('button', { name: 'Bevestigen' }).click();
        await pagina.getByRole('status').getByText(`Aanvraag ${tweede.nummer} is toegewezen aan`).waitFor();
      },
    },
    {
      naam: 'bijstand beoordelen: niets beoordeeld',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        await pagina.goto(url(`/bijstand/aanvragen/${tweede.id}`));
        await pagina.getByRole('button', { name: `Oppakken aanvraag ${tweede.nummer}`, exact: true }).click();
        await pagina.getByRole('link', { name: 'Beoordeling', exact: true }).click();
        await vragen(pagina).waitFor();
        await pagina.getByText('Doel: bijstand beoordelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'bijstand beoordelen: het besluit van de Raad, zonder invoer verstuurd',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Besluit overnemen' }).click();
        await raad(pagina).getByRole('button', { name: 'Overnemen' }).click();
        await raad(pagina).getByText('Kies de soort toevoeging.').waitFor();
      },
    },
    {
      naam: 'bijstand beoordelen: het besluit van de Raad overgenomen',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        const f = raad(pagina);
        await f.getByLabel('Eigen bijdrage').fill('424,00');
        await f.getByRole('radio', { name: 'Gewone toevoeging' }).check();
        await f.getByRole('radio', { name: 'Ja' }).check();
        await f.getByLabel('Datum van het besluit').fill('2026-10-28');
        await f.getByLabel('Kenmerk van de Raad').fill('SYN-AXE');
        await f.getByLabel('Dag waarop de gemeente het besluit ontving').fill('2026-11-03');
        await f.getByRole('button', { name: 'Overnemen' }).click();
        await melding(pagina, /^Het besluit van de Raad is overgenomen/);
      },
    },
    {
      naam: 'bijstand beoordelen: een nee zonder toelichting',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        await vragen(pagina).getByRole('radio', { name: 'Nee' }).check();
        await vragen(pagina).getByRole('button', { name: 'Beoordeling opslaan' }).click();
        await vragen(pagina).getByText('Schrijf in de toelichting waarom.').waitFor();
      },
    },
    {
      naam: 'bijstand beoordelen: elke vraag ja, opgeslagen',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        for (const vraag of [/^1\. /, /^2\. /, /^3\. /]) {
          await vragen(pagina).getByRole('group', { name: vraag }).getByRole('radio', { name: 'Ja' }).check();
        }
        await vragen(pagina).getByRole('button', { name: 'Beoordeling opslaan' }).click();
        await melding(pagina, /^De beoordeling is opgeslagen als versie 1/);
      },
    },
    {
      naam: 'bijstand beoordelen: het inkomen verbeteren',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Inkomen verbeteren' }).click();
        const f = pagina.getByRole('form', { name: 'Inkomen verbeteren' });
        await f.getByRole('radio', { name: /^Het gemiddelde van/ }).check();
        await f.getByRole('button', { name: 'Vastleggen' }).click();
        await f.getByText(/^Vul een bedrag in/).waitFor();
      },
    },
    {
      naam: 'bijstand beoordelen: een eerdere melding',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        await pagina
          .getByRole('form', { name: 'Inkomen verbeteren' })
          .getByRole('button', { name: 'Annuleren' })
          .click();
        await pagina.getByRole('button', { name: 'Eerdere melding vastleggen' }).click();
        await pagina.getByRole('form', { name: 'Eerdere melding vastleggen' }).waitFor();
      },
    },
    {
      naam: 'bijstand berekenen: andere kosten zonder bedrag',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        await pagina
          .getByRole('form', { name: 'Eerdere melding vastleggen' })
          .getByRole('button', { name: 'Annuleren' })
          .click();
        await pagina.goto(url(`/bijstand/aanvragen/${tweede.id}/berekening`));
        await pagina.getByRole('button', { name: 'Andere kosten toevoegen' }).click();
        await pagina.getByRole('button', { name: 'Rekenen', exact: true }).click();
        await pagina.getByText(/^Vul een bedrag in/).waitFor();
        await pagina.getByText('Doel: bijstand beoordelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'bijstand berekenen: er is niet gerekend',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Andere kosten 1 weghalen' }).click();
        await pagina.getByRole('button', { name: 'Rekenen', exact: true }).click();
        await pagina
          .getByRole('region', { name: 'Proefberekening' })
          .getByText(/^Er is niet gerekend/)
          .waitFor();
      },
    },
    {
      naam: 'bijstand: om stukken vragen, zonder laatste dag',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        await pagina.goto(url(`/bijstand/aanvragen/${tweede.id}`));
        await pagina.getByRole('button', { name: 'Om stukken vragen' }).click();
        await stukken(pagina).getByRole('button', { name: 'Vraag versturen' }).click();
        await stukken(pagina).getByText('Vul een bestaande dag in.').waitFor();
      },
    },
    {
      naam: 'bijstand: om stukken gevraagd, met de brief',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        // Dat besluit is hierboven al overgenomen; de API weigert er dan nog om te vragen (R-063).
        await stukken(pagina).getByRole('checkbox', { name: 'Besluit van de Raad voor Rechtsbijstand' }).uncheck();
        await stukken(pagina).getByLabel('Laatste dag om ze te sturen').fill(dagInNederland(14));
        await stukken(pagina).getByRole('button', { name: 'Vraag versturen' }).click();
        await melding(pagina, /^De vraag om stukken is vastgelegd/);
        await pagina.getByRole('button', { name: 'Brief afdrukken' }).waitFor();
      },
    },
    {
      naam: 'bijstand: de ontvangst van een stuk vastleggen',
      wie: 'inkomensconsulent',
      async zet(pagina) {
        const naam = 'Ontvangst vastleggen: Bewijs van inkomen';
        await pagina.getByRole('button', { name: naam }).click();
        await pagina.getByRole('form', { name: naam }).getByRole('button', { name: 'Vastleggen' }).click();
        await pagina.getByRole('form', { name: naam }).getByText('Vul een bestaande dag in.').waitFor();
      },
    },
  ],
};
