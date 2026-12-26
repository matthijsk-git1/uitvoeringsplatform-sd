import type { Page } from 'playwright';
import { conceptVeranderd } from '../../../apps/werkplek/src/voorbeelden/concept-veranderd.ts';
import { gedeeld } from '../../../apps/werkplek/src/voorbeelden/delen.ts';
import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { nietOvergenomen } from '../../../apps/werkplek/src/voorbeelden/niet-overgenomen.ts';
import {
  geenInstemming,
  geenWijziging,
  legeOnderwerpen,
  ongeldigOnderwerp,
} from '../../../apps/werkplek/src/voorbeelden/niet-gedeeld.ts';
import {
  concept,
  geenVerslag,
  metOpenCorrectie,
  naCorrecties,
  verstrekt,
  volledig,
} from '../../../apps/werkplek/src/voorbeelden/verslag.ts';
import { versie2 } from '../../../apps/werkplek/src/voorbeelden/verschillen.ts';
import { verwerkt } from '../../../apps/werkplek/src/voorbeelden/verwerkt.ts';
import { nietGevonden, ok, PEILDATUM, type Scherm } from '../scherm.ts';
import { verslagMetKop } from '../koppen.ts';

// Het verslag van het onderzoek (W4): het concept lezen en opslaan, met de zeven onderwerpen a tot en met g en de
// wettekst als uitleg (stap 2), delen met de inwoner met de weigeringen (stap 3), en na het delen de versies met de
// reactie en de correcties, met verwerken en niet overnemen (stap 4). De voorbeelden zijn die van de componenttests.
const PAD = '/api/meldingen/M-1/verslag';
const adres = `/meldingen/M-1/verslag?peildatum=${PEILDATUM}`;
const opgeslagen = `PUT ${PAD}`;
const delen = `POST ${PAD}/verstrekken`;
const verwerken = `POST ${PAD}/correcties/CV-2/verwerken`;
const nietOvernemen = `POST ${PAD}/correcties/CV-2/niet-overnemen`;
const UITLEG = 'Synthetisch: in het gesprek ging het over de winkel om de hoek, niet over de markt.';

/** Verwerken in een nieuwe versie, na een aanpassing van onderwerp a. */
async function pasAanEnVerwerk(pagina: Page): Promise<void> {
  await pagina
    .getByRole('textbox', { name: 'Inhoud onderwerp a' })
    .fill('Synthetisch: de inwoner wil weer zelf boodschappen doen, ook op de markt.');
  await pagina.getByRole('button', { name: 'Verwerken in een nieuwe versie' }).click();
}

/** Niet overnemen, met de uitleg. */
async function nietOver(pagina: Page, uitleg: string): Promise<void> {
  await pagina.getByRole('button', { name: 'Niet overnemen', exact: true }).click();
  await pagina.getByRole('textbox', { name: 'Uitleg aan de inwoner' }).fill(uitleg);
  await pagina.getByRole('button', { name: 'Niet overnemen, met deze uitleg' }).click();
}

/** De knop Delen en dan Ja, delen. */
async function deel(pagina: Page): Promise<void> {
  await pagina.getByRole('button', { name: 'Delen met de inwoner' }).click();
  await pagina.getByRole('button', { name: 'Ja, delen' }).click();
}

export const scherm: Scherm = {
  titel: 'Verslag',
  wie: consulent,
  toestanden: [
    {
      naam: 'nog-geen-verslag',
      beschrijving: 'Nog geen verslag: de zeven lege onderwerpen met de wettekst',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(geenVerslag)) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Onderwerp g' }),
    },
    {
      naam: 'concept',
      beschrijving: 'Een concept: ingevuld, niet van toepassing met een reden, en leeg',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(concept)) },
      klaar: (pagina) => pagina.getByRole('textbox', { name: 'Reden onderwerp d' }),
    },
    {
      naam: 'opgeslagen',
      beschrijving: 'Na het opslaan, met een bevestiging',
      adres,
      bff: {
        [`GET ${PAD}`]: ok(verslagMetKop(concept)),
        [opgeslagen]: ok({ ...concept, bijgewerkt: '2026-11-16T13:05:00.000Z' }),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Opslaan' }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText('Het concept is opgeslagen.'),
    },
    {
      naam: 'niet-opgeslagen',
      beschrijving: 'Niet van toepassing zonder reden: de API weigert, de invoer blijft staan',
      adres,
      bff: {
        [`GET ${PAD}`]: ok(verslagMetKop(concept)),
        [opgeslagen]: { status: 422, lichaam: { statusCode: 422, message: 'onderwerp f: reden ontbreekt' } },
      },
      async handeling(pagina) {
        await pagina.getByRole('checkbox', { name: 'Niet van toepassing onderwerp f' }).check();
        await pagina.getByRole('button', { name: 'Opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/reden ontbreekt/),
    },
    {
      naam: 'even-bezet',
      beschrijving: 'Even bezet (503, ADR-0033): opnieuw proberen',
      adres,
      bff: {
        [`GET ${PAD}`]: ok(verslagMetKop(concept)),
        [opgeslagen]: { status: 503, lichaam: { statusCode: 503, message: 'Even bezet, probeer het zo opnieuw' } },
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Opslaan' }).click(),
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Even bezet/),
    },
    {
      naam: 'sessie-verlopen',
      beschrijving: 'De sessie verliep tijdens het schrijven (401): de tekst blijft staan, met hoe je verder kunt',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(concept)), [opgeslagen]: { status: 401 } },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Opslaan' }).click(),
      klaar: (pagina) =>
        pagina.getByRole('alert').filter({ hasText: 'Je sessie is verlopen; het concept is niet opgeslagen.' }),
    },
    {
      naam: 'toegang-vervallen',
      beschrijving: 'Zonder toegang bij opslaan (404) sluit het formulier en verdwijnt de dossierinhoud',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(concept)), [opgeslagen]: { status: 404 } },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Opslaan' }).click(),
      klaar: (pagina) => pagina.getByRole('alert').filter({ hasText: 'Je hebt geen toegang meer tot deze melding.' }),
    },
    {
      naam: 'delen-bevestigen',
      beschrijving: 'Een volledig verslag delen: eerst de vraag, want het kan niet terug',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(volledig)) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Delen met de inwoner' }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, delen' }),
    },
    {
      naam: 'na-het-delen',
      beschrijving: 'Na het delen: de versie en het tijdstip, en het formulier op slot',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(volledig)), [delen]: ok(gedeeld) },
      handeling: deel,
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Het verslag is gedeeld met de inwoner/),
    },
    {
      naam: 'eerst-opslaan',
      beschrijving: 'Delen met wijzigingen die nog niet zijn opgeslagen: eerst opslaan, er gaat niets weg',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(volledig)) },
      async handeling(pagina) {
        await pagina
          .getByRole('textbox', { name: 'Inhoud onderwerp b' })
          .fill('Synthetisch: een tweede trapleuning en een beugel bij de voordeur.');
        await pagina.getByRole('button', { name: 'Delen met de inwoner' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Sla het verslag eerst op/),
    },
    {
      naam: 'niet-gedeeld-leeg',
      beschrijving: 'Niet gedeeld: twee onderwerpen leeg, met de fout aan elk leeg veld',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(concept)), [delen]: { status: 422, lichaam: legeOnderwerpen } },
      handeling: deel,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/onderwerp f en g zijn leeg/),
    },
    {
      naam: 'niet-gedeeld-geen-instemming',
      beschrijving: 'Niet gedeeld: de inwoner stemde niet in met berichten via het portaal',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(volledig)), [delen]: { status: 422, lichaam: geenInstemming } },
      handeling: deel,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet ingestemd met berichten via het portaal/),
    },
    {
      naam: 'delen-even-bezet',
      beschrijving: 'Delen terwijl de melding even bezet is (503 met Retry-After, ADR-0033)',
      adres,
      bff: {
        [`GET ${PAD}`]: ok(verslagMetKop(volledig)),
        [delen]: { status: 503, lichaam: { statusCode: 503 }, headers: { 'Retry-After': '2' } },
      },
      handeling: deel,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/over 2 seconden/),
    },
    {
      naam: 'al-gedeeld',
      beschrijving: 'Al gedeeld, bijvoorbeeld in een ander tabblad (409): opnieuw opgehaald, op slot',
      adres,
      bff: {
        [`GET ${PAD}`]: (eerder) => ok(verslagMetKop(eerder.includes(delen) ? verstrekt : volledig)),
        [delen]: { status: 409, lichaam: { statusCode: 409, message: 'Het verslag is al verstrekt' } },
      },
      handeling: deel,
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Het verslag was al gedeeld/),
    },
    {
      naam: 'delen-concept-veranderd',
      beschrijving: 'Niet gedeeld: intussen opgeslagen in een ander tabblad (409, B5); opnieuw opgehaald',
      adres,
      bff: {
        [`GET ${PAD}`]: (eerder) =>
          ok(
            verslagMetKop(
              eerder.includes(delen)
                ? {
                    ...volledig,
                    bijgewerkt: '2026-11-16T13:10:00.000Z',
                    onderwerpen: volledig.onderwerpen.map((o) =>
                      o.letter === 'a' ? { ...o, inhoud: 'Synthetisch: in een ander tabblad aangepast.' } : o,
                    ),
                  }
                : volledig,
            ),
          ),
        [delen]: { status: 409, lichaam: conceptVeranderd },
      },
      handeling: deel,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/het is intussen opgeslagen/),
    },
    {
      naam: 'gedeeld',
      beschrijving: 'Al gedeeld met de inwoner: te lezen, op slot',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(verstrekt)) },
      klaar: (pagina) => pagina.getByText(/Een nieuwe versie komt er alleen met een correctieverzoek/),
    },
    {
      naam: 'met-open-correctie',
      beschrijving:
        'Gedeeld, met de reactie en een open correctieverzoek: het formulier weer open, verwerken of niet overnemen',
      adres: `${adres}#correctieverzoek-CV-2`,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(metOpenCorrectie)) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Verwerken in een nieuwe versie' }),
    },
    {
      naam: 'verwerken-bevestigen',
      beschrijving: 'Onderwerp a aangepast, verwerken: eerst de vraag, want de nieuwe versie gaat naar de inwoner',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(metOpenCorrectie)) },
      handeling: pasAanEnVerwerk,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, verwerken' }),
    },
    {
      naam: 'correctie-verwerkt',
      beschrijving: 'Verwerkt: versie 2 gedeeld, het verzoek verwerkt, het formulier weer op slot',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(metOpenCorrectie)), [verwerken]: ok(verwerkt) },
      async handeling(pagina) {
        await pasAanEnVerwerk(pagina);
        await pagina.getByRole('button', { name: 'Ja, verwerken' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Het correctieverzoek is verwerkt/),
    },
    {
      naam: 'niet-verwerkt-geen-wijziging',
      beschrijving: 'Niet verwerkt: het verslag is niet veranderd sinds de laatste versie (reden uit de API)',
      adres,
      bff: {
        [`GET ${PAD}`]: ok(verslagMetKop(metOpenCorrectie)),
        [verwerken]: { status: 422, lichaam: geenWijziging },
      },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Verwerken in een nieuwe versie' }).click();
        await pagina.getByRole('button', { name: 'Ja, verwerken' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet veranderd sinds de laatste versie/),
    },
    {
      naam: 'niet-verwerkt-concept-veranderd',
      beschrijving: 'Niet verwerkt: intussen opgeslagen in een ander tabblad (409, B5); eerst vergelijken (AUD-021)',
      adres,
      bff: {
        [`GET ${PAD}`]: (eerder) =>
          ok(
            verslagMetKop(
              eerder.includes(verwerken)
                ? {
                    ...metOpenCorrectie,
                    conceptversie: (metOpenCorrectie.conceptversie ?? 0) + 1,
                    bijgewerkt: '2026-11-16T13:10:00.000Z',
                    onderwerpen: metOpenCorrectie.onderwerpen.map((o) =>
                      o.letter === 'b' ? { ...o, inhoud: 'Synthetisch: in een ander tabblad aangepast.' } : o,
                    ),
                  }
                : metOpenCorrectie,
            ),
          ),
        [verwerken]: { status: 409, lichaam: conceptVeranderd },
      },
      async handeling(pagina) {
        await pasAanEnVerwerk(pagina);
        await pagina.getByRole('button', { name: 'Ja, verwerken' }).click();
      },
      klaar: (pagina) => pagina.getByRole('heading', { name: 'Het concept is intussen gewijzigd' }),
    },
    {
      naam: 'niet-verwerkt-ongeldig-onderwerp',
      beschrijving: 'Niet verwerkt: onderwerp d klopt niet, met de fout aan dat veld en de focus erop (#256)',
      adres,
      bff: {
        [`GET ${PAD}`]: ok(verslagMetKop(metOpenCorrectie)),
        [verwerken]: { status: 422, lichaam: ongeldigOnderwerp },
      },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Verwerken in een nieuwe versie' }).click();
        await pagina.getByRole('button', { name: 'Ja, verwerken' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/onderwerp d klopt niet/),
    },
    {
      naam: 'niet-overnemen-uitleg-ontbreekt',
      beschrijving: 'Niet overnemen zonder uitleg: de fout aan het veld',
      adres,
      bff: {
        [`GET ${PAD}`]: ok(verslagMetKop(metOpenCorrectie)),
        [nietOvernemen]: { status: 422, lichaam: { statusCode: 422, message: 'Ongeldige invoer: uitleg ontbreekt' } },
      },
      handeling: (pagina) => nietOver(pagina, ''),
      klaar: (pagina) => pagina.getByText('Schrijf een uitleg voor de inwoner, van hoogstens 2.000 tekens.'),
    },
    {
      naam: 'niet-overgenomen',
      beschrijving: 'Niet overgenomen, met de uitleg die de inwoner leest; het formulier weer op slot',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(metOpenCorrectie)), [nietOvernemen]: ok(nietOvergenomen) },
      handeling: (pagina) => nietOver(pagina, UITLEG),
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Het correctieverzoek is niet overgenomen/),
    },
    {
      naam: 'na-correcties',
      beschrijving: 'Twee versies met de reactie, een verzoek verwerkt in versie 2 en een niet overgenomen',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(naCorrecties)) },
      klaar: (pagina) => pagina.getByRole('table', { name: 'Versies van het verslag' }),
    },
    {
      naam: 'na-correcties-verschillen',
      beschrijving: 'Wat veranderde in versie 2: het blok open, onderwerp a was en werd, de rest ongewijzigd (#273)',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(naCorrecties)), [`GET ${PAD}/versies/2/verschillen`]: ok(versie2) },
      handeling: (pagina) => pagina.getByText(/^Wat veranderde in versie 2/).click(),
      klaar: (pagina) => pagina.getByRole('heading', { name: 'Onderwerp a: veranderd' }),
    },
    {
      naam: 'na-correcties-verschillen-fout',
      beschrijving: 'Wat veranderde in versie 2, maar de verschillen konden niet worden opgehaald: sluiten en opnieuw',
      adres,
      bff: { [`GET ${PAD}`]: ok(verslagMetKop(naCorrecties)), [`GET ${PAD}/versies/2/verschillen`]: { status: 500 } },
      handeling: (pagina) => pagina.getByText(/^Wat veranderde in versie 2/).click(),
      klaar: (pagina) => pagina.getByRole('alert').getByText(/konden niet worden opgehaald/),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet gevonden of niet aan jou toegewezen',
      adres,
      bff: { [`GET ${PAD}`]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
