import {
  aanvraagIngetrokken,
  afwijzing,
  beschikking,
  bijstandsaanvullingGevraagd,
  bijstandsbesluit,
  bijstandsontvangstbevestiging,
  jeugdaanvraagIngetrokken,
  jeugdafwijzing,
  jeugdbesluit,
  jeugdontvangstbevestiging,
  jeugdreactieGevraagd,
  ontvangstbevestiging,
  ontvangstbevestigingAanvraag,
  reactieGevraagd,
  verslagVersie1,
  verslagVersie1Vervangen,
  verslagVersie2,
  voorkeurOpnieuwInstellen,
} from '../../../apps/portaal/src/voorbeelden/bericht.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { nietGevonden, ok, type Scherm } from '../scherm.ts';

// Eén bericht (R-021): de ontvangstbevestiging van een melding, het bericht bij een verstrekte versie van het verslag
// (R-014, R-017), of na een herstel het bericht om de keuze voor e-mail opnieuw in te stellen (KG9).
const api = (id: string) => `GET /api/portaal/berichten/${id}`;

export const scherm: Scherm = {
  titel: 'Bericht',
  wie: inwoner,
  toestanden: [
    {
      naam: 'ontvangstbevestiging',
      beschrijving: 'De ontvangstbevestiging als bericht',
      adres: `/berichten/${ontvangstbevestiging.id}`,
      bff: { [api(ontvangstbevestiging.id)]: ok(ontvangstbevestiging) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Uw melding is ontvangen' }),
    },
    {
      naam: 'verslag',
      beschrijving: 'Het verslag van het onderzoek staat klaar (versie 1)',
      adres: `/berichten/${verslagVersie1.id}`,
      bff: { [api(verslagVersie1.id)]: ok(verslagVersie1) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Het verslag van het onderzoek staat klaar' }),
    },
    {
      naam: 'verslag-nieuwere-versie',
      beschrijving: 'Het bericht bij versie 1, terwijl er intussen een nieuwere versie is',
      adres: `/berichten/${verslagVersie1Vervangen.id}`,
      bff: { [api(verslagVersie1Vervangen.id)]: ok(verslagVersie1Vervangen) },
      klaar: (pagina) => pagina.getByText('Er is intussen een nieuwere versie van het verslag', { exact: false }),
    },
    {
      naam: 'verslag-nieuwe-versie',
      beschrijving: 'Er is een nieuwe versie van het verslag, na een verzoek om correctie (versie 2)',
      adres: `/berichten/${verslagVersie2.id}`,
      bff: { [api(verslagVersie2.id)]: ok(verslagVersie2) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Er is een nieuwe versie van het verslag' }),
    },
    {
      naam: 'ontvangstbevestiging-aanvraag',
      beschrijving: 'De ontvangstbevestiging van de aanvraag, met de uiterste beslisdatum (R-025)',
      adres: `/berichten/${ontvangstbevestigingAanvraag.id}`,
      bff: { [api(ontvangstbevestigingAanvraag.id)]: ok(ontvangstbevestigingAanvraag) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' }),
    },
    {
      naam: 'beschikking',
      beschrijving: 'De beschikking: het besluit, de motivering, bezwaar en namens wie (R-030)',
      adres: `/berichten/${beschikking.id}`,
      bff: { [api(beschikking.id)]: ok(beschikking) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Besluit op uw aanvraag' }),
    },
    {
      naam: 'afwijzing',
      beschrijving: 'De beschikking bij een afwijzing: de gronden met hun artikel en wat de gemeente vroeg (R-088)',
      adres: `/berichten/${afwijzing.id}`,
      bff: { [api(afwijzing.id)]: ok(afwijzing) },
      klaar: (pagina) => pagina.getByText('Afgewezen', { exact: true }),
    },
    {
      naam: 'reactie-gevraagd',
      beschrijving: 'De inwoner kan reageren voordat de gemeente afwijst (R-089)',
      adres: `/berichten/${reactieGevraagd.id}`,
      bff: { [api(reactieGevraagd.id)]: ok(reactieGevraagd) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'U kunt reageren voordat wij beslissen' }),
    },
    {
      naam: 'aanvraag-ingetrokken',
      beschrijving: 'De bevestiging dat de aanvraag is ingetrokken (R-048)',
      adres: `/berichten/${aanvraagIngetrokken.id}`,
      bff: { [api(aanvraagIngetrokken.id)]: ok(aanvraagIngetrokken) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag is ingetrokken' }),
    },
    {
      naam: 'jeugd-ontvangstbevestiging',
      beschrijving: 'De ontvangstbevestiging van een aanvraag voor jeugdhulp (R-037 van jeugd)',
      adres: `/berichten/${jeugdontvangstbevestiging.id}`,
      bff: { [api(jeugdontvangstbevestiging.id)]: ok(jeugdontvangstbevestiging) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag voor jeugdhulp is ontvangen' }),
    },
    {
      naam: 'jeugd-besluit',
      beschrijving:
        'Het besluit op een aanvraag voor jeugdhulp, met voor wie, de aanbieder en bezwaar (R-043 van jeugd)',
      adres: `/berichten/${jeugdbesluit.id}`,
      bff: { [api(jeugdbesluit.id)]: ok(jeugdbesluit) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Besluit op uw aanvraag voor jeugdhulp' }),
    },
    {
      naam: 'jeugd-afwijzing',
      beschrijving: 'Een afwijzing: de gronden, ook met het artikel uit de verordening (R-093 van jeugd)',
      adres: `/berichten/${jeugdafwijzing.id}`,
      bff: { [api(jeugdafwijzing.id)]: ok(jeugdafwijzing) },
      klaar: (pagina) => pagina.getByText('Afgewezen', { exact: true }),
    },
    {
      naam: 'jeugd-reactie-gevraagd',
      beschrijving: 'De ouder kan reageren voordat de gemeente afwijst (R-094 van jeugd)',
      adres: `/berichten/${jeugdreactieGevraagd.id}`,
      bff: { [api(jeugdreactieGevraagd.id)]: ok(jeugdreactieGevraagd) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'U kunt reageren voordat wij beslissen' }),
    },
    {
      naam: 'jeugd-aanvraag-ingetrokken',
      beschrijving: 'De bevestiging dat de aanvraag voor jeugdhulp is ingetrokken (R-049 van jeugd)',
      adres: `/berichten/${jeugdaanvraagIngetrokken.id}`,
      bff: { [api(jeugdaanvraagIngetrokken.id)]: ok(jeugdaanvraagIngetrokken) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag voor jeugdhulp is ingetrokken' }),
    },
    {
      naam: 'voorkeur-opnieuw-instellen',
      beschrijving: 'Na een herstel uit een back-up: stel uw keuze voor e-mail opnieuw in',
      adres: `/berichten/${voorkeurOpnieuwInstellen.id}`,
      bff: { [api(voorkeurOpnieuwInstellen.id)]: ok(voorkeurOpnieuwInstellen) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Naar uw keuze voor e-mail' }),
    },
    {
      naam: 'bijstand-ontvangstbevestiging',
      beschrijving: 'De ontvangstbevestiging van een aanvraag voor bijzondere bijstand (R-060 van inkomen)',
      adres: `/berichten/${bijstandsontvangstbevestiging.id}`,
      bff: { [api(bijstandsontvangstbevestiging.id)]: ok(bijstandsontvangstbevestiging) },
      klaar: (pagina) =>
        pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag voor bijzondere bijstand is ontvangen' }),
    },
    {
      naam: 'bijstand-aanvulling-gevraagd',
      beschrijving: 'De gemeente vraagt om stukken voor een aanvraag voor bijzondere bijstand (R-063 van inkomen)',
      adres: `/berichten/${bijstandsaanvullingGevraagd.id}`,
      bff: { [api(bijstandsaanvullingGevraagd.id)]: ok(bijstandsaanvullingGevraagd) },
      klaar: (pagina) =>
        pagina.getByRole('heading', { level: 1, name: 'De gemeente vraagt om stukken voor uw aanvraag' }),
    },
    {
      naam: 'bijstand-besluit',
      beschrijving: 'Het besluit over bijzondere bijstand, met de berekening (R-068 van inkomen)',
      adres: `/berichten/${bijstandsbesluit.id}`,
      bff: { [api(bijstandsbesluit.id)]: ok(bijstandsbesluit) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Besluit over uw bijzondere bijstand' }),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet gevonden, of niet van u (404)',
      adres: '/berichten/B-9',
      bff: { [api('B-9')]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Bericht niet gevonden' }),
    },
    {
      naam: 'fout',
      beschrijving: 'Het bericht kon niet worden opgehaald',
      adres: `/berichten/${ontvangstbevestiging.id}`,
      bff: { [api(ontvangstbevestiging.id)]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Het bericht kon niet worden opgehaald/),
    },
  ],
};
