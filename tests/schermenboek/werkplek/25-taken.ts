import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  geenTaken,
  takenMetRetourbericht,
  takenNietVerzonden,
  takenVanElkeSoort,
} from '../../../apps/werkplek/src/voorbeelden/taken.ts';
import { verhuisd } from '../../../apps/werkplek/src/voorbeelden/vergelijking.ts';
import { ok, PEILDATUM, type Scherm } from '../scherm.ts';

// Mijn taken (W7): de open taken van de meldingen die aan jou zijn toegewezen, met soort, melding, aanleiding en sinds
// wanneer, een overdracht afhandelen (besluit 6), een toewijzing opnieuw versturen en een taak retourbericht afhandelen zonder
// opnieuw te versturen (R-033). De voorbeelden zijn die van de componenttests.
export const scherm: Scherm = {
  titel: 'Mijn taken',
  wie: consulent,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Overdracht en correctieverzoek bij dezelfde melding, en een mogelijke dubbele persoon',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/taken': ok(takenVanElkeSoort) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Mijn taken/ }),
    },
    {
      naam: 'dubbele-persoon-beoordelen',
      beschrijving:
        'Een mogelijke dubbele persoon beoordelen: alleen wat gelijk is en wat verschilt, geen gegevens (R-006)',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: {
        'GET /api/taken': ok(takenVanElkeSoort),
        'GET /api/meldingen/M-3/taken/T-2/vergelijking': ok(verhuisd),
      },
      handeling: (pagina) =>
        pagina.getByRole('button', { name: 'Mogelijke dubbele persoon bij melding 2026-000003 beoordelen' }).click(),
      klaar: (pagina) => pagina.getByRole('group', { name: 'Waarom is het iemand anders?' }),
    },
    {
      naam: 'overdracht-afgehandeld',
      beschrijving: 'Na het afhandelen van de overdracht: de bevestiging en de lijst zonder die taak',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: {
        'GET /api/taken': (eerder) =>
          ok(
            eerder.includes('POST /api/meldingen/M-1/taken/T-1/afhandelen')
              ? { taken: takenVanElkeSoort.taken.slice(1) }
              : takenVanElkeSoort,
          ),
        'POST /api/meldingen/M-1/taken/T-1/afhandelen': ok({ taak: 'T-1', status: 'afgehandeld' }),
      },
      handeling: async (pagina) => {
        await pagina.getByRole('button', { name: /^Overdracht van melding 2026-000001 .* afhandelen$/ }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText('De overdracht van melding 2026-000001 is afgehandeld.'),
    },
    {
      naam: 'retourbericht',
      beschrijving: 'Taken retourbericht: de aanbieder keurde af, en de aanbieder reageerde niet (R-032)',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/taken': ok(takenMetRetourbericht) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Mijn taken/ }),
    },
    {
      naam: 'niet-verzonden',
      beschrijving:
        'Een taak retourbericht omdat het versturen steeds mislukt: geen Opnieuw versturen, wel afhandelen (R-032)',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/taken': ok(takenNietVerzonden) },
      klaar: (pagina) => pagina.getByRole('button', { name: /^Taak afhandelen bij melding 2026-000004/ }),
    },
    {
      naam: 'niet-verzonden-afhandelen',
      beschrijving: 'De taak afhandelen met een reden terwijl het systeem blijft proberen te versturen (R-032)',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/taken': ok(takenNietVerzonden) },
      handeling: async (pagina) => {
        await pagina.getByRole('button', { name: /^Taak afhandelen bij melding 2026-000004/ }).click();
      },
      klaar: (pagina) => pagina.getByRole('textbox', { name: 'Reden' }),
    },
    {
      naam: 'opnieuw-verstuurd',
      beschrijving: 'Na opnieuw versturen: de bevestiging en de lijst zonder die taak (R-033)',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: {
        'GET /api/taken': (eerder) =>
          ok(
            eerder.includes('POST /api/meldingen/M-1/taken/T-4/opnieuw-versturen')
              ? { taken: takenMetRetourbericht.taken.slice(1) }
              : takenMetRetourbericht,
          ),
        'POST /api/meldingen/M-1/taken/T-4/opnieuw-versturen': ok({
          taak: 'T-4',
          status: 'afgehandeld',
          opnieuwVerstuurd: true,
        }),
      },
      handeling: async (pagina) => {
        await pagina.getByRole('button', { name: /^Toewijzing van melding 2026-000001 opnieuw versturen/ }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/wordt opnieuw naar de aanbieder verstuurd/),
    },
    {
      naam: 'niet-opnieuw-versturen',
      beschrijving:
        'Het formulier om een taak retourbericht af te handelen zonder opnieuw te versturen, met de reden (R-033)',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/taken': ok(takenMetRetourbericht) },
      handeling: async (pagina) => {
        await pagina
          .getByRole('button', {
            name: /^Niet opnieuw versturen: taak bij melding 2026-000001 afhandelen met een reden$/,
          })
          .click();
      },
      klaar: (pagina) => pagina.getByRole('textbox', { name: 'Reden' }),
    },
    {
      naam: 'niet-opnieuw-versturen-zonder-reden',
      beschrijving: 'Afhandelen zonder reden: de fout bij het veld (R-033)',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/taken': ok(takenMetRetourbericht) },
      handeling: async (pagina) => {
        await pagina
          .getByRole('button', {
            name: /^Niet opnieuw versturen: taak bij melding 2026-000001 afhandelen met een reden$/,
          })
          .click();
        await pagina.getByRole('button', { name: 'Taak afhandelen' }).click();
      },
      klaar: (pagina) => pagina.getByText('Vul een reden in.'),
    },
    {
      naam: 'niet-opnieuw-verstuurd',
      beschrijving: 'Na afhandelen zonder opnieuw te versturen: de bevestiging en de lijst zonder die taak (R-033)',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: {
        'GET /api/taken': (eerder) =>
          ok(
            eerder.includes('POST /api/meldingen/M-1/taken/T-4/niet-opnieuw-versturen')
              ? { taken: takenMetRetourbericht.taken.slice(1) }
              : takenMetRetourbericht,
          ),
        'POST /api/meldingen/M-1/taken/T-4/niet-opnieuw-versturen': ok({
          taak: 'T-4',
          status: 'afgehandeld',
          opnieuwVerstuurd: false,
        }),
      },
      handeling: async (pagina) => {
        await pagina
          .getByRole('button', {
            name: /^Niet opnieuw versturen: taak bij melding 2026-000001 afhandelen met een reden$/,
          })
          .click();
        await pagina.getByRole('textbox', { name: 'Reden' }).fill('Synthetische reden: de zorg is anders geregeld.');
        await pagina.getByRole('button', { name: 'Taak afhandelen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/Er is niets opnieuw verstuurd/),
    },
    {
      naam: 'leeg',
      beschrijving: 'Geen open taken',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/taken': ok(geenTaken) },
      klaar: (pagina) => pagina.getByText('Er zijn geen open taken bij de meldingen die aan jou zijn toegewezen.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De taken konden niet worden opgehaald',
      adres: `/taken?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/taken': { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
