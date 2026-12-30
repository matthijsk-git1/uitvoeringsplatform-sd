import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import {
  geenRaadplegingen,
  raadplegingen,
  raadplegingenBijTweeMeldingen,
  raadplegingenMetBesluit,
  raadplegingenMetBijstand,
  raadplegingenMetJeugdhulp,
  raadplegingenMetVerstrekking,
} from '../../../apps/portaal/src/voorbeelden/raadplegingen.ts';
import { ok, type Scherm } from '../scherm.ts';

// Wie zag mijn gegevens (P5, R-024, ADR-0036): per dag de rol, bekeken of vastgelegd, het aantal en het doel, zonder naam
// of tijdstip; onderaan wat er niet staat.
const LIJST = 'GET /api/portaal/raadplegingen';

export const scherm: Scherm = {
  titel: 'Wie zag mijn gegevens',
  wie: inwoner,
  toestanden: [
    {
      naam: 'gevuld',
      beschrijving: 'Per dag: consulent, teamleider en automatisch, bij een melding en zonder',
      adres: '/raadplegingen',
      bff: { [LIJST]: ok(raadplegingen) },
      klaar: (pagina) => pagina.getByRole('list', { name: 'Wie uw gegevens zag' }),
    },
    {
      naam: 'met-besluit',
      beschrijving: 'Na een besluit: wie het voorbereidde, controleerde en nam, zonder naam (R-029, R-030)',
      adres: '/raadplegingen',
      bff: { [LIJST]: ok(raadplegingenMetBesluit) },
      klaar: (pagina) => pagina.getByText('Medewerker die het besluit neemt'),
    },
    {
      naam: 'met-verstrekking',
      beschrijving: 'Na het bekendmaken: de gegevens gingen automatisch naar de aanbieder, met diens naam (R-031)',
      adres: '/raadplegingen',
      bff: { [LIJST]: ok(raadplegingenMetVerstrekking) },
      klaar: (pagina) => pagina.getByText(/Verstrekt aan Aanbieder Vlietdorp/),
    },
    {
      naam: 'twee-meldingen',
      beschrijving: 'Bij meer dan één melding kan de inwoner er een kiezen',
      adres: '/raadplegingen',
      bff: { [LIJST]: ok(raadplegingenBijTweeMeldingen) },
      klaar: (pagina) => pagina.getByRole('combobox', { name: 'Toon' }),
    },
    {
      naam: 'met-bijstand',
      beschrijving: 'Een aanvraag voor bijzondere bijstand naast een melding (R-072 van inkomen, V-I36)',
      adres: '/raadplegingen',
      bff: { [LIJST]: ok(raadplegingenMetBijstand) },
      klaar: (pagina) => pagina.getByText('Consulent bijzondere bijstand'),
    },
    {
      naam: 'met-jeugdhulp',
      beschrijving:
        'Een aanvraag voor jeugdhulp die de ouder zelf deed, naast een melding (R-037 en R-039 van jeugd, V-J26)',
      adres: '/raadplegingen',
      bff: { [LIJST]: ok(raadplegingenMetJeugdhulp) },
      klaar: (pagina) => pagina.getByText('Consulent jeugdhulp'),
    },
    {
      naam: 'leeg',
      beschrijving: 'Nog niets in de lijst',
      adres: '/raadplegingen',
      bff: { [LIJST]: ok(geenRaadplegingen) },
      klaar: (pagina) => pagina.getByText('Er staat nog niets in de lijst.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De lijst kon niet worden opgehaald',
      adres: '/raadplegingen',
      bff: { [LIJST]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/De lijst kon niet worden opgehaald/),
    },
  ],
};
