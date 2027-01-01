import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { doorstuurbrief, sluitbrief } from '../../../apps/werkplek/src/voorbeelden/eindebrief.ts';
import {
  alVastgesteld,
  besluitAangeboden,
  doorgestuurd,
  gesloten,
  metAanvraag,
  zonderAanvraag,
} from '../../../apps/werkplek/src/voorbeelden/zaakeinde.ts';
import { nietGevonden, ok, type Scherm } from '../scherm.ts';

// Een zaak doorsturen, sluiten zonder besluit en weer openen (R-091 en R-092; ADR-0055). De voorbeelden zijn die van de componenttests.
const adres = '/meldingen/M-2/einde';
const EINDE = 'GET /api/meldingen/M-2/einde';
const SLUITEN = 'POST /api/meldingen/M-2/sluiten';
const BRIEF = 'POST /api/meldingen/M-2/einde/brief';

export const scherm: Scherm = {
  titel: 'Doorsturen of sluiten',
  wie: consulent,
  toestanden: [
    {
      naam: 'zonder-aanvraag',
      beschrijving: 'Nog geen aanvraag: de melding doorsturen, of de zaak sluiten om een van vier redenen',
      adres,
      bff: { [EINDE]: ok(zonderAanvraag) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Melding doorsturen' }),
    },
    {
      naam: 'doorsturen-bevestigen',
      beschrijving: 'Naar wie, wanneer en waarom, met de vraag en het gevolg (R-091)',
      adres,
      bff: { [EINDE]: ok(metAanvraag) },
      handeling: async (pagina) => {
        await pagina.getByRole('radio', { name: 'Een andere gemeente' }).check();
        await pagina.getByLabel('Naam van de gemeente of instantie').fill('Gemeente Heuvelstad');
        await pagina.getByLabel('Dag waarop je doorstuurde').fill('2026-11-19');
        await pagina.getByLabel('Waarom stuurde je door?').fill('Synthetisch: u woont sinds deze maand in Heuvelstad.');
        await pagina.getByRole('button', { name: 'Doorsturen vastleggen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, leg het doorsturen vast' }),
    },
    {
      naam: 'besluit-bij-een-ander',
      beschrijving: 'Het besluit ligt bij de toetser: doorsturen kan dan niet, sluiten wel',
      adres,
      bff: { [EINDE]: ok(besluitAangeboden) },
      klaar: (pagina) => pagina.getByText(/Doorsturen kan dan niet/),
    },
    {
      naam: 'sluiten-zonder-invoer',
      beschrijving: 'Dubbel, zonder het nummer van de andere zaak: een fout bij het veld',
      adres,
      bff: { [EINDE]: ok(metAanvraag) },
      handeling: async (pagina) => {
        await pagina.getByRole('radio', { name: 'Er loopt al een zaak over hetzelfde' }).check();
        await pagina.getByRole('button', { name: 'Zaak sluiten' }).click();
      },
      klaar: (pagina) => pagina.getByLabel('Zaaknummer van de zaak die doorloopt'),
    },
    {
      naam: 'andere-zaak-niet-gevonden',
      beschrijving: 'Het nummer klopt niet (422): wat er mis is bij het veld',
      adres,
      bff: {
        [EINDE]: ok(metAanvraag),
        [SLUITEN]: { status: 422, lichaam: { reden: 'andere zaak niet gevonden' } },
      },
      handeling: async (pagina) => {
        await pagina.getByRole('radio', { name: 'Er loopt al een zaak over hetzelfde' }).check();
        await pagina.getByLabel('Zaaknummer van de zaak die doorloopt').fill('2026-000999');
        await pagina.getByRole('button', { name: 'Zaak sluiten' }).click();
        await pagina.getByRole('button', { name: 'Ja, sluit de zaak' }).click();
      },
      klaar: (pagina) => pagina.getByText(/^Met dit nummer is geen andere zaak/),
    },
    {
      naam: 'sluiten-bevestigen',
      beschrijving: 'De inwoner is overleden: er gaat niets meer uit, en dat staat bij de vraag (R-092)',
      adres,
      bff: { [EINDE]: ok(metAanvraag) },
      handeling: async (pagina) => {
        await pagina.getByRole('radio', { name: 'De inwoner is overleden' }).check();
        await pagina.getByRole('button', { name: 'Zaak sluiten' }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, sluit de zaak' }),
    },
    {
      naam: 'gesloten',
      beschrijving: 'Gesloten, met waarom, wat er eerder gebeurde en de weg om de zaak weer te openen',
      adres,
      bff: { [EINDE]: ok(gesloten) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Zaak weer openen' }),
    },
    {
      naam: 'gesloten-brief',
      beschrijving: 'Zonder instemming met het portaal: de bevestiging van het sluiten om af te drukken',
      adres,
      bff: { [EINDE]: ok(gesloten), [BRIEF]: ok(sluitbrief) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'Uw zaak is gesloten' }),
    },
    {
      naam: 'doorgestuurd',
      beschrijving: 'Doorgestuurd: naar wie, wanneer en waarom; er kan niets meer',
      adres,
      bff: { [EINDE]: ok(doorgestuurd) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Doorgestuurd' }),
    },
    {
      naam: 'doorgestuurd-brief',
      beschrijving: 'Zonder instemming met het portaal: de bevestiging van het doorsturen om af te drukken',
      adres,
      bff: {
        [EINDE]: ok({
          ...doorgestuurd,
          doorsturing: doorgestuurd.doorsturing && { ...doorgestuurd.doorsturing, kanaal: 'post' },
        }),
        [BRIEF]: ok(doorstuurbrief),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'Uw melding is doorgestuurd' }),
    },
    {
      naam: 'al-vastgesteld',
      beschrijving: 'Het besluit is al vastgesteld: doorsturen of sluiten kan niet',
      adres,
      bff: { [EINDE]: ok(alVastgesteld) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Doorsturen of sluiten kan niet' }),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'De melding is er niet, of is van een ander (404)',
      adres,
      bff: { [EINDE]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
