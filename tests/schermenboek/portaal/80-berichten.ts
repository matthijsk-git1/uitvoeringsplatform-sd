import type { Page } from 'playwright';
import {
  berichten,
  berichtenMetEinde,
  berichtenMetJeugdeinde,
  berichtenMetVerslag,
  berichtenNaHerstel,
  berichtenVanDrieDomeinen,
  berichtenVanTweeDomeinen,
  geenBerichten,
} from '../../../apps/portaal/src/voorbeelden/berichten.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { kennisgeving, kennisgevingNaHerstel } from '../../../apps/portaal/src/voorbeelden/kennisgeving.ts';
import { type Antwoord, nietGevonden, ok, type Scherm } from '../scherm.ts';

// De berichten van de gemeente (R-021) en de e-mail als er een bericht klaarstaat (Awb 2:10, ADR-0031). Na een herstel
// uit een back-up vraagt het portaal de keuze voor e-mail opnieuw in te stellen (KG9).
const BERICHTEN = 'GET /api/portaal/berichten';
const VOORKEUR = 'GET /api/portaal/kennisgeving';
const OPSLAAN = 'PUT /api/portaal/kennisgeving';

const opslaan = (pagina: Page) => pagina.getByRole('button', { name: 'Opslaan' }).click();
const met = (antwoord: Antwoord) => ({ [BERICHTEN]: ok(berichten), [VOORKEUR]: ok(kennisgeving), [OPSLAAN]: antwoord });

export const scherm: Scherm = {
  titel: 'Berichten',
  wie: inwoner,
  toestanden: [
    {
      naam: 'een-bericht',
      beschrijving: 'Eén bericht, met een e-mailadres voor de kennisgeving',
      adres: '/berichten',
      bff: { [BERICHTEN]: ok(berichten), [VOORKEUR]: ok(kennisgeving) },
      klaar: (pagina) => pagina.getByLabel('Uw e-mailadres'),
    },
    {
      naam: 'met-verslag',
      beschrijving: 'Met een bericht bij elke verstrekte versie van het verslag (R-014)',
      adres: '/berichten',
      bff: { [BERICHTEN]: ok(berichtenMetVerslag), [VOORKEUR]: ok(kennisgeving) },
      klaar: (pagina) => pagina.getByRole('link', { name: /^Verslag van het onderzoek van / }).first(),
    },
    {
      naam: 'met-einde',
      beschrijving:
        'De gemeente stuurde een melding door en sloot een zaak: van beide een bericht (R-091 en R-092 van wmo-aanvraag)',
      adres: '/berichten',
      bff: { [BERICHTEN]: ok(berichtenMetEinde), [VOORKEUR]: ok(kennisgeving) },
      klaar: (pagina) => pagina.getByRole('link', { name: /^Uw zaak is gesloten/ }),
    },
    {
      naam: 'met-jeugdeinde',
      beschrijving: 'Hetzelfde bij jeugdhulp, zonder naam van het kind (R-095 en R-096 van jeugd)',
      adres: '/berichten',
      bff: { [BERICHTEN]: ok(berichtenMetJeugdeinde), [VOORKEUR]: ok(kennisgeving) },
      klaar: (pagina) => pagina.getByRole('link', { name: /^Uw zaak over jeugdhulp is gesloten/ }),
    },
    {
      naam: 'twee-domeinen',
      beschrijving: 'Berichten van de Wmo en van Jeugd in één lijst, zonder naam van het kind',
      adres: '/berichten',
      bff: { [BERICHTEN]: ok(berichtenVanTweeDomeinen), [VOORKEUR]: ok(kennisgeving) },
      klaar: (pagina) => pagina.getByRole('link', { name: /^Besluit op uw aanvraag voor jeugdhulp van / }),
    },
    {
      naam: 'drie-domeinen',
      beschrijving: 'Ook berichten over bijzondere bijstand (R-060, R-063 en R-068 van inkomen)',
      adres: '/berichten',
      bff: { [BERICHTEN]: ok(berichtenVanDrieDomeinen), [VOORKEUR]: ok(kennisgeving) },
      klaar: (pagina) =>
        pagina.getByRole('link', { name: /^Ontvangstbevestiging van uw aanvraag voor bijzondere bijstand van / }),
    },
    {
      naam: 'geen-berichten',
      beschrijving: 'Nog geen berichten',
      adres: '/berichten',
      bff: { [BERICHTEN]: ok(geenBerichten), [VOORKEUR]: ok(kennisgeving) },
      klaar: (pagina) => pagina.getByText('Er zijn nog geen berichten.'),
    },
    {
      naam: 'nog-geen-zaak',
      beschrijving: 'Nog geen melding of aanvraag: waar en wanneer het e-mailadres gevraagd wordt',
      adres: '/berichten',
      bff: { [BERICHTEN]: ok(geenBerichten), [VOORKEUR]: nietGevonden },
      klaar: (pagina) => pagina.getByText(/Bij uw eerste melding of aanvraag vragen wij uw e-mailadres/),
    },
    {
      naam: 'na-herstel',
      beschrijving: 'Na een herstel uit een back-up: stel uw keuze voor e-mail opnieuw in (KG9)',
      adres: '/berichten',
      bff: { [BERICHTEN]: ok(berichtenNaHerstel), [VOORKEUR]: ok(kennisgevingNaHerstel) },
      klaar: (pagina) => pagina.getByText(/Uw keuze voor e-mail is misschien niet meer juist/),
    },
    {
      naam: 'voorkeur-opgeslagen',
      beschrijving: 'De keuze voor e-mail opgeslagen',
      adres: '/berichten',
      bff: met(ok(kennisgeving)),
      handeling: opslaan,
      klaar: (pagina) => pagina.getByRole('status').getByText('Uw voorkeur is opgeslagen.'),
    },
    {
      naam: 'adres-geweigerd',
      beschrijving: 'De API weigert het e-mailadres (422): een fout bij het veld',
      adres: '/berichten',
      bff: met({ status: 422 }),
      handeling: opslaan,
      klaar: (pagina) => pagina.getByText('Vul een geldig e-mailadres in, of vink de e-mail uit.'),
    },
    {
      naam: 'opslaan-fout',
      beschrijving: 'De keuze voor e-mail kon niet worden opgeslagen',
      adres: '/berichten',
      bff: met({ status: 500 }),
      handeling: opslaan,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw voorkeur kon niet worden opgeslagen/),
    },
    {
      naam: 'voorkeur-fout',
      beschrijving: 'De berichten wel, de keuze voor e-mail niet opgehaald',
      adres: '/berichten',
      bff: { [BERICHTEN]: ok(berichten), [VOORKEUR]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw voorkeur kon niet worden opgehaald/),
    },
    {
      naam: 'berichten-fout',
      beschrijving: 'De berichten konden niet worden opgehaald',
      adres: '/berichten',
      bff: { [BERICHTEN]: { status: 500 }, [VOORKEUR]: ok(kennisgeving) },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/De berichten konden niet worden opgehaald/),
    },
  ],
};
