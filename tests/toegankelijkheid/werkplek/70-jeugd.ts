import type { Page } from 'playwright';
import { teamnaam } from '../../drivers/context.ts';
import {
  maakJeugdbesluitBekendAlsTestgegeven,
  stelJeugdbesluitVastPerPostAlsTestgegeven,
  zetJeugdaanvraagKlaarAlsTestgegeven,
} from '../../drivers/database/testgegevens-via-de-database.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { dagErna } from '../../dsl/portaal.ts';
import { vandaag } from '../../dsl/raadplegingen.ts';
import { type Scherm, TESTGEBRUIKERS, url, zoekZaak } from './scherm.ts';

// De werkplek van Jeugd (R-041 van jeugd): Joost wijst een aanvraag van deze run toe aan Jasmijn, die haar opent, oppakt en
// behandelt: de andere ouder, een blokkade, de beoordeling en een document (R-039, R-040, R-042), de woonplaats en het besluit
// tot en met aanbieden (R-047, R-043). Vóór dat aanbieden loopt ze langs een afwijzing en het uitstel (R-093, R-094). De vraag om een reactie en die om een aanvulling (R-094) gaan niet
// uit, want zonder BSN is het gezag niet te bepalen: hier staat dus de weigering, en wat er na een vraag komt, staat bij de Wmo en in het schermenboek. Jamila opent het besluit tot en met de vraag; vaststellen doet de check niet, want het
// kind en de ouder hebben geen BSN; het vastgestelde besluit per post en de toewijzing aan de aanbieder (R-044) komen daarom als testgegeven. De brief zelf staat in het schermenboek. Tot slot sluit Jasmijn
// het dossier (R-046). Een eigen Jeugdteam met een unieke naam per run (LES-0011). Leeg en de weigeringen staan in de componenttests
// (`apps/werkplek/src/Jeugdschermen.test.tsx`) en het schermenboek. De doelbalk moet het doel van Jeugd noemen.

const TEAM = 'Team Axe Jeugd';
const ANDERE_OUDER = 'Uitkomst over de andere ouder vastleggen';
const WOONADRES = 'Het woonadres van het kind';
const BEOORDELING = [
  'Hulpvraag',
  'Problemen',
  'Nodige hulp',
  'Eigen mogelijkheden',
  'Andere wet',
  'Betrokkenheid van het kind',
  'Verantwoordelijke',
];
const { jeugdconsulent, jeugdteamleider } = TESTGEBRUIKERS;
let aanvraag = '';
/** Hoe het scherm de aanvraag noemt (R-051 van wmo-melding). */
let nummer = '';

const toewijzen = (pagina: Page) => pagina.getByRole('form', { name: `Aanvraag ${nummer} toewijzen` });
const oppakken = (pagina: Page) => pagina.getByRole('button', { name: `Oppakken aanvraag ${nummer}`, exact: true });

export const scherm: Scherm = {
  wie: 'jeugdteamleider',
  async testgegevens() {
    aanvraag = await zetJeugdaanvraagKlaarAlsTestgegeven(TEAM, jeugdteamleider.gemeente, {
      [jeugdteamleider.naam]: 'jeugdteamleider',
      [jeugdconsulent.naam]: 'jeugdconsulent',
    });
    nummer = await zaaknummerVan(jeugdteamleider.gemeente, aanvraag);
  },
  toestanden: [
    {
      naam: 'jeugd: de teamwerkvoorraad, nog niet toegewezen',
      async zet(pagina) {
        await pagina.goto(url('/jeugd/team'));
        await zoekZaak(pagina, nummer);
        await pagina
          .getByRole('table', { name: /^Teamwerkvoorraad Jeugd/ })
          .getByText(nummer, { exact: true })
          .waitFor();
        await pagina.getByText('Doel: jeugd werk verdelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd toewijzen: het formulier, zonder consulent de fout van de API bij het veld',
      async zet(pagina) {
        await pagina.getByRole('button', { name: `Toewijzen aanvraag ${nummer}`, exact: true }).click();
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
          .getByText(`Aanvraag ${nummer} is toegewezen aan ${jeugdconsulent.naam}`)
          .waitFor();
      },
    },
    {
      naam: 'jeugd: werk in één keer overdragen, zonder keuzes de fout van de API bij het veld',
      async zet(pagina) {
        await pagina.goto(url('/jeugd/team/overdragen'));
        const formulier = pagina.getByRole('form', { name: 'Werk overdragen' });
        await formulier.waitFor();
        // Met één team staat het er als zin, met meer is het een keuze (LES-0011: een andere run kan hem een team gegeven hebben).
        const teamkeuze = formulier.getByRole('combobox', { name: 'Team' });
        if ((await teamkeuze.count()) > 0) await teamkeuze.selectOption({ label: teamnaam(TEAM) });
        else await formulier.getByText(`Het werk gaat over binnen ${teamnaam(TEAM)}.`, { exact: true }).waitFor();
        await formulier.getByRole('button', { name: 'Overdragen' }).click();
        await formulier.getByText('Kies een reden.', { exact: true }).waitFor();
        await pagina.getByText('Doel: jeugd werk verdelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: waar ligt het werk, de aantallen per stap',
      async zet(pagina) {
        await pagina.goto(url('/jeugd/team/waar-ligt-het-werk'));
        const tabel = pagina.getByRole('table', { name: teamnaam(TEAM), exact: true });
        await tabel.getByRole('link', { name: /^Besluit voorbereiden/ }).waitFor();
        await pagina.getByText('Doel: jeugd werk verdelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: waar ligt het werk, de aanvragen in een stap',
      async zet(pagina) {
        await pagina
          .getByRole('table', { name: teamnaam(TEAM), exact: true })
          .getByRole('link', { name: /^Besluit voorbereiden/ })
          .click();
        await pagina
          .getByRole('table', { name: /^Zaken in deze stap/ })
          .getByText(nummer, { exact: true })
          .waitFor();
        await pagina.getByText('Doel: jeugd werk verdelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: de werkvoorraad van de consulent',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.goto(url('/jeugd'));
        await zoekZaak(pagina, nummer);
        await oppakken(pagina).waitFor();
        await pagina.getByText('Doel: jeugdhulp beoordelen.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: één aanvraag, nog niet opgepakt',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('link', { name: nummer, exact: true }).click();
        await pagina.getByRole('heading', { level: 1, name: `Aanvraag ${nummer}` }).waitFor();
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
        await pagina
          .getByRole('region', { name: 'Eerst nodig' })
          .getByText(/^Houdt het besluit tegen: andere ouder/)
          .waitFor();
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
        await pagina.getByRole('link', { name: 'Overzicht', exact: true }).click();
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
      naam: 'jeugd: de woonplaats vastleggen, zonder keuze de fout van de API bij het veld',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}`));
        await pagina.getByRole('button', { name: 'Woonplaats vastleggen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Vastleggen', exact: true }).click();
        await pagina.getByText('Kies een uitkomst.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: de woonplaats vastgelegd, geen blokkade en geen bezwaar van de andere ouder',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('radio', { name: 'In deze gemeente', exact: true }).check();
        await pagina.getByRole('radio', { name: WOONADRES, exact: true }).check();
        await pagina.getByRole('button', { name: 'Vastleggen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Woonplaats opnieuw vastleggen', exact: true }).waitFor();
        await pagina.getByRole('button', { name: 'Blokkade opheffen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ja, opheffen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ouder blokkeren', exact: true }).waitFor();
        await pagina.getByRole('button', { name: ANDERE_OUDER, exact: true }).click();
        await pagina.getByRole('radio', { name: 'Geen bezwaar gebleken', exact: true }).check();
        await pagina.getByLabel('Dag van het contact', { exact: true }).fill('2026-11-04');
        await pagina.getByRole('radio', { name: 'Telefoon', exact: true }).check();
        await pagina.getByRole('button', { name: 'Vastleggen', exact: true }).click();
        await pagina.getByText('Geen bezwaar gebleken (telefoon)', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: de beoordeling, volledig opgeslagen',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('link', { name: 'Beoordeling', exact: true }).click();
        for (const deel of BEOORDELING) {
          await pagina.getByRole('textbox', { name: deel, exact: true }).fill(`Synthetisch: ${deel.toLowerCase()}.`);
        }
        await pagina.getByRole('button', { name: 'Beoordeling opslaan', exact: true }).click();
        await pagina.getByText('De beoordeling is opgeslagen als versie 2.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: het besluit voorbereiden, zonder keuze de fout bij de vraag',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}/besluit`));
        await pagina.getByRole('button', { name: 'Concept opslaan', exact: true }).click();
        await pagina.getByText('Kies wat de gemeente besluit.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: het besluit voorbereiden, een leeg concept opgeslagen',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('radio', { name: 'Toekennen', exact: true }).check();
        await pagina.getByRole('button', { name: 'Concept opslaan', exact: true }).click();
        await pagina.getByText('Het concept is opgeslagen als versie 1.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: het besluit aanbieden, geweigerd met wat er ontbreekt',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Aanbieden om vast te stellen', exact: true }).click();
        await pagina.getByText(/^Het besluit is niet aangeboden/).waitFor();
      },
    },
    {
      naam: 'jeugd: afwijzen, met de gronden en wat de gemeente vroeg',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('radio', { name: 'Afwijzen', exact: true }).check();
        await pagina.getByRole('checkbox', { name: 'Het gezin werkt niet mee aan het onderzoek' }).check();
        await pagina.getByLabel('Wat vroeg de gemeente?').fill('Synthetisch: een gesprek.');
        await pagina.getByLabel('Op welke dag vroeg de gemeente dit?').fill(vandaag());
        await pagina.getByRole('button', { name: 'Nog een dag toevoegen' }).click();
        await pagina.getByLabel('Op welke dag nog meer? (2)').waitFor();
      },
    },
    {
      naam: 'jeugd: de ouder eerst laten reageren, zonder invoer de fout bij het veld',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('radio', { name: 'Ja', exact: true }).check();
        await pagina.getByRole('button', { name: 'Concept opslaan', exact: true }).click();
        await pagina.getByText('Het concept is opgeslagen als versie 2.', { exact: true }).waitFor();
        await pagina.getByRole('button', { name: 'Om een reactie vragen', exact: true }).click();
        await pagina.getByText('Schrijf op welke gegevens afwijken.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: de vraag gaat niet uit, met waarom',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByLabel('Welke gegevens wijken af?').fill('Synthetisch: school schrijft iets anders.');
        await pagina.getByLabel('Laatste dag om te reageren').fill(dagErna(vandaag(), 1));
        await pagina.getByRole('button', { name: 'Om een reactie vragen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ja, vraag om een reactie', exact: true }).click();
        await pagina
          .getByRole('alert')
          .getByText(/^De vraag is niet gesteld\./)
          .waitFor();
      },
    },
    {
      naam: 'jeugd: uitstel vastleggen, met de vraag en het gevolg',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.locator('summary', { hasText: 'Uitstel met instemming' }).click();
        const formulier = pagina.getByRole('form', { name: 'Uitstel vastleggen', exact: true });
        await formulier.getByLabel('Dag waarop de ouder instemde').fill(vandaag());
        await formulier.getByRole('radio', { name: 'Per e-mail', exact: true }).check();
        await formulier.getByLabel('Eerste dag van het uitstel').fill(vandaag());
        await formulier.getByLabel('Laatste dag van het uitstel').fill(dagErna(vandaag(), 6));
        await formulier.getByRole('button', { name: 'Uitstel vastleggen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ja, leg het uitstel vast', exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: om een aanvulling vragen, zonder invoer de fout bij het veld',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        // De vraag over het uitstel gaat eerst weg.
        await pagina.getByRole('button', { name: 'Annuleren', exact: true }).click();
        await pagina.locator('summary', { hasText: 'Om een aanvulling van de aanvraag vragen' }).click();
        await pagina.getByRole('button', { name: 'Om een aanvulling vragen', exact: true }).click();
        await pagina.getByText('Schrijf op wat er ontbreekt.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: de vraag om een aanvulling gaat niet uit, met waarom',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByLabel('Wat ontbreekt er?').fill('Synthetisch: een verslag van school.');
        await pagina.getByLabel('Laatste dag om aan te vullen').fill(dagErna(vandaag(), 7));
        await pagina.getByRole('button', { name: 'Om een aanvulling vragen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ja, vraag om een aanvulling', exact: true }).click();
        // De eerste melding hoort bij de vraag om een reactie.
        await pagina
          .getByRole('alert')
          .getByText(/^De vraag is niet gesteld\./)
          .nth(1)
          .waitFor();
      },
    },
    {
      naam: 'jeugd: het besluit aangeboden',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        const besluit = pagina.getByRole('form', { name: 'Besluit', exact: true });
        await besluit.getByRole('radio', { name: 'Toekennen', exact: true }).check();
        await besluit.getByLabel('Aanbieder', { exact: true }).selectOption('aanbieder-vlietdorp');
        await besluit.getByLabel('Ingangsdatum', { exact: true }).fill('2027-02-01');
        await besluit.getByLabel('Einddatum', { exact: true }).fill('2027-07-31');
        await besluit.getByLabel('Omvang: volume', { exact: true }).fill('2');
        await besluit.getByLabel('Omvang: eenheid', { exact: true }).selectOption('uur');
        await besluit.getByLabel('Omvang: frequentie', { exact: true }).selectOption('per week');
        await besluit.getByLabel('Motivering', { exact: true }).fill('Synthetische motivering.');
        // Het kind en de ouder staan niet in de BRP, dus een bericht aan de aanbieder is er niet te maken (R-044).
        await besluit
          .getByLabel('Reden om geen bericht naar de aanbieder te sturen (optioneel)', { exact: true })
          .fill('Synthetische reden.');
        await besluit.getByRole('button', { name: 'Concept opslaan', exact: true }).click();
        await pagina.getByText('Het concept is opgeslagen als versie 3.', { exact: true }).waitFor();
        await besluit.getByRole('button', { name: 'Aanbieden om vast te stellen', exact: true }).click();
        await pagina.getByText(/^Het besluit is aangeboden\. Een ander stelt het vast/).waitFor();
      },
    },
    {
      naam: 'jeugd: de besluiten die op vaststellen wachten',
      wie: 'jeugdbesluitvormer',
      async zet(pagina) {
        await pagina.goto(url('/jeugd/besluiten'));
        await pagina.getByRole('link', { name: nummer, exact: true }).waitFor();
        await pagina.getByText(/Doel: jeugdbesluit nemen/).waitFor();
      },
    },
    {
      naam: 'jeugd: een besluit vaststellen, met de vraag',
      wie: 'jeugdbesluitvormer',
      async zet(pagina) {
        await pagina.getByRole('link', { name: nummer, exact: true }).click();
        await pagina.getByRole('button', { name: 'Vaststellen en bekendmaken', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ja, vaststellen en bekendmaken', exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: een besluit per post versturen, zonder dag de fout bij het veld',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await stelJeugdbesluitVastPerPostAlsTestgegeven(aanvraag, jeugdconsulent.gemeente);
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}/besluit`));
        await pagina.getByRole('button', { name: 'Brief openen', exact: true }).waitFor();
        await pagina.getByRole('button', { name: 'Verzending vastleggen', exact: true }).click();
        await pagina.getByText('Vul de dag in waarop de brief op de post ging.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: een besluit per post versturen, met de vraag',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByLabel('Dag waarop de brief is verstuurd', { exact: true }).fill('2026-11-30');
        await pagina.getByRole('button', { name: 'Verzending vastleggen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ja, het besluit is verstuurd', exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: de toewijzing zonder bericht, en een fout in het telefoonnummer bij het veld',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await maakJeugdbesluitBekendAlsTestgegeven(aanvraag, jeugdconsulent.gemeente);
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}`));
        await pagina.getByRole('button', { name: 'Toewijzing opnieuw versturen', exact: true }).click();
        await pagina.getByLabel('Telefoonnummer van de ouder (optioneel)', { exact: true }).fill('112');
        await pagina.getByRole('button', { name: 'Nieuw bericht klaarzetten', exact: true }).click();
        await pagina.getByText(/^Vul een Nederlands telefoonnummer in/).waitFor();
      },
    },
    {
      naam: 'jeugd: een taak over de toewijzing afhandelen zonder uitkomst, met de fout bij het veld',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.goto(url(`/jeugd/aanvragen/${aanvraag}`));
        await pagina
          .getByRole('button', { name: 'Taak afhandelen: Contactgegeven van de ouder beoordelen', exact: true })
          .click();
        await pagina.getByRole('button', { name: 'Taak afhandelen', exact: true }).click();
        await pagina.getByText('Kies een uitkomst.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: het dossier sluiten, met de vraag',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('radio', { name: 'Hulp op een andere manier toegewezen', exact: true }).check();
        await pagina.getByLabel('Toelichting', { exact: true }).fill('Synthetisch: telefonisch geregeld.');
        await pagina.getByRole('button', { name: 'Taak afhandelen', exact: true }).click();
        await pagina.locator('summary', { hasText: 'Dossier sluiten' }).click();
        await pagina.getByRole('button', { name: 'Dossier sluiten', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ja, dossier sluiten', exact: true }).waitFor();
      },
    },
    {
      naam: 'jeugd: het gesloten dossier, met de bewaartermijn',
      wie: 'jeugdconsulent',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, dossier sluiten', exact: true }).click();
        await pagina.getByText('8.1.2 Individuele jeugdhulpvoorziening verstrekt', { exact: true }).waitFor();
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
