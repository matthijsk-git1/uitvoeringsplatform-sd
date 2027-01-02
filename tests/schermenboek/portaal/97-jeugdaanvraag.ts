import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import {
  jeugdaanvraag,
  jeugdaanvraagBesluitPerPost,
  jeugdaanvraagDoorgestuurd,
  jeugdaanvraagGeslotenZonderBericht,
  jeugdaanvraagIngetrokken,
  jeugdaanvraagIngetrokkenPerPost,
  jeugdaanvraagMetBesluit,
  jeugdaanvraagTeLaatVoorInstemmen,
  jeugdaanvraagWachtOpAanvulling,
  jeugdaanvraagZonderInstemming,
} from '../../../apps/portaal/src/voorbeelden/jeugdaanvraag.ts';
import { geenJeugddocumenten, jeugddocumenten } from '../../../apps/portaal/src/voorbeelden/jeugddocumenten.ts';
import { nietGevonden, ok, type Scherm } from '../scherm.ts';

// Eén eigen aanvraag voor jeugdhulp (R-039).
const adres = `/jeugd/aanvragen/${jeugdaanvraag.id}`;
const AANVRAAG = `GET /api/portaal/jeugd/aanvragen/${jeugdaanvraag.id}`;
const DOCUMENTEN = `${AANVRAAG}/documenten`;

export const scherm: Scherm = {
  titel: 'Aanvraag voor jeugdhulp',
  wie: inwoner,
  toestanden: [
    {
      naam: 'aanvraag',
      beschrijving: 'Voor wie, wat, de hulpvraag en de uiterste beslisdatum',
      adres,
      bff: { [AANVRAAG]: ok(jeugdaanvraag), [DOCUMENTEN]: ok(geenJeugddocumenten) },
      klaar: (pagina) => pagina.getByText('Er zijn nog geen documenten met u gedeeld.'),
    },
    {
      naam: 'alsnog-instemmen',
      beschrijving: 'De ouder stemde niet in: alsnog kiezen voor het portaal, tot het besluit is vastgesteld (R-037)',
      adres,
      bff: { [AANVRAAG]: ok(jeugdaanvraagZonderInstemming), [DOCUMENTEN]: ok(geenJeugddocumenten) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ik wil berichten in dit portaal krijgen' }),
    },
    {
      naam: 'zonder-instemming',
      beschrijving: 'De ouder stemde niet in en het besluit is vastgesteld: het komt per post',
      adres,
      bff: { [AANVRAAG]: ok(jeugdaanvraagTeLaatVoorInstemmen), [DOCUMENTEN]: ok(geenJeugddocumenten) },
      klaar: (pagina) => pagina.getByText(/^U krijgt het besluit per post, niet via dit portaal\./),
    },
    {
      naam: 'met-document',
      beschrijving: 'De gemeente deelde een document (R-042)',
      adres,
      bff: { [AANVRAAG]: ok(jeugdaanvraag), [DOCUMENTEN]: ok(jeugddocumenten) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Informatie van school' }),
    },
    {
      naam: 'wacht-op-aanvulling',
      beschrijving: 'De gemeente wacht op een aanvulling: de laatste dag is nog niet bekend, met waarom (R-094)',
      adres,
      bff: { [AANVRAAG]: ok(jeugdaanvraagWachtOpAanvulling), [DOCUMENTEN]: ok(geenJeugddocumenten) },
      klaar: (pagina) => pagina.getByText('nog niet bekend, de gemeente wacht op iets van u'),
    },
    {
      naam: 'met-besluit',
      beschrijving: 'Het besluit is bekendgemaakt: de dag en een link naar het bericht (R-043)',
      adres,
      bff: { [AANVRAAG]: ok(jeugdaanvraagMetBesluit), [DOCUMENTEN]: ok(jeugddocumenten) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Lees het besluit' }),
    },
    {
      naam: 'besluit-per-post',
      beschrijving: 'Het besluit ging per post: de dag van versturen, en geen link naar een bericht (R-043)',
      adres,
      bff: { [AANVRAAG]: ok(jeugdaanvraagBesluitPerPost), [DOCUMENTEN]: ok(geenJeugddocumenten) },
      klaar: (pagina) => pagina.getByText('Per post verstuurd op'),
    },
    {
      naam: 'ingetrokken',
      beschrijving: 'De ouder trok de aanvraag in: de dag, en een link naar de bevestiging (R-049)',
      adres,
      bff: { [AANVRAAG]: ok(jeugdaanvraagIngetrokken), [DOCUMENTEN]: ok(geenJeugddocumenten) },
      klaar: (pagina) => pagina.getByText(/^U heeft deze aanvraag ingetrokken\./),
    },
    {
      naam: 'ingetrokken-per-post',
      beschrijving: 'Ingetrokken zonder instemming met het portaal: de bevestiging komt per post (R-049)',
      adres,
      bff: { [AANVRAAG]: ok(jeugdaanvraagIngetrokkenPerPost), [DOCUMENTEN]: ok(geenJeugddocumenten) },
      klaar: (pagina) => pagina.getByText(/^U heeft deze aanvraag ingetrokken\./),
    },
    {
      naam: 'doorgestuurd',
      beschrijving: 'Doorgestuurd: geen beslisdatum meer, met de link naar de bevestiging (R-095)',
      adres,
      bff: { [AANVRAAG]: ok(jeugdaanvraagDoorgestuurd), [DOCUMENTEN]: ok(geenJeugddocumenten) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Lees de bevestiging' }),
    },
    {
      naam: 'gesloten-zonder-bericht',
      beschrijving: 'Gesloten zonder bericht: geen reden, en niets over acute nood (R-096)',
      adres,
      bff: { [AANVRAAG]: ok(jeugdaanvraagGeslotenZonderBericht), [DOCUMENTEN]: ok(geenJeugddocumenten) },
      klaar: (pagina) => pagina.getByText(/^De gemeente heeft deze zaak gesloten\./),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Bestaat niet, of deze ouder mag nu niet meekijken (404)',
      adres,
      bff: { [AANVRAAG]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Aanvraag niet gevonden' }),
    },
    {
      naam: 'fout',
      beschrijving: 'De aanvraag kon niet worden opgehaald',
      adres,
      bff: { [AANVRAAG]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/De aanvraag kon niet worden opgehaald/),
    },
  ],
};
