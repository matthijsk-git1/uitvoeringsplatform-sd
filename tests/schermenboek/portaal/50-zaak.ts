import type { Page } from 'playwright';
import {
  aanvraagDoorgestuurd,
  aanvraagGedaan,
  aanvraagIngetrokken,
  aanvraagMetBesluit,
  aanvraagMetBesluitPerPost,
  aanvraagZonderInstemming,
  nogGeenAanvraag,
  oudeAanvraag,
} from '../../../apps/portaal/src/voorbeelden/aanvraag.ts';
import { documenten, geenDocumenten } from '../../../apps/portaal/src/voorbeelden/documenten.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { planOntvangen } from '../../../apps/portaal/src/voorbeelden/plan.ts';
import {
  afgerondeZaak,
  doorgestuurdeZaak,
  geslotenZaak,
  oudeZaak,
  zaak,
  zaakMetPlan,
  zaakZonderVerslag,
} from '../../../apps/portaal/src/voorbeelden/zaak.ts';
import { type Antwoord, nietGevonden, ok, type Scherm } from '../scherm.ts';

// Eén eigen melding: termijn, hulpvraag, de aanvraag (R-016, R-025) en het besluit (R-030), het verslag, het persoonlijk plan (R-020) en wat de
// consulent deelde (R-018). Niet gevonden of niet van u is voor het portaal hetzelfde (R-007).
const adres = `/meldingen/${zaak.id}`;
const ZAAK = `GET /api/portaal/meldingen/${zaak.id}`;
const DOCUMENTEN = `GET /api/portaal/meldingen/${zaak.id}/documenten`;
const AANVRAAG = `GET /api/portaal/meldingen/${zaak.id}/aanvraag`;
const PLAN = `POST /api/portaal/meldingen/${zaak.id}/persoonlijk-plan`;

/** Een verzonnen PDF; de nagebootste BFF kijkt niet naar de inhoud. */
const PDF = Buffer.from('%PDF-1.7 synthetisch');

async function stuurPlan(pagina: Page): Promise<void> {
  await pagina.getByLabel('Kies uw plan').setInputFiles({ name: 'plan.pdf', mimeType: 'application/pdf', buffer: PDF });
  await pagina.getByRole('button', { name: 'Plan versturen' }).click();
}

/** De zaak met een verstrekt verslag en een gedeeld document, plus wat het plan oplevert. */
const metPlan = (plan: Antwoord) => ({
  [ZAAK]: ok(zaak),
  [AANVRAAG]: ok(nogGeenAanvraag),
  [DOCUMENTEN]: ok(documenten),
  [PLAN]: plan,
});

export const scherm: Scherm = {
  titel: 'Eén eigen melding',
  wie: inwoner,
  toestanden: [
    {
      naam: 'met-verslag-en-document',
      beschrijving: 'Met een verstrekt verslag en een gedeeld document',
      adres,
      bff: { [AANVRAAG]: ok(nogGeenAanvraag), [ZAAK]: ok(zaak), [DOCUMENTEN]: ok(documenten) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Offerte: traplift' }),
    },
    {
      naam: 'afgerond-met-bewaartermijn',
      beschrijving:
        'Afgehandeld met een besluit: hoe lang de gemeente de gegevens bewaart en op grond waarvan, zonder datum (R-034)',
      adres,
      bff: { [AANVRAAG]: ok(aanvraagMetBesluit), [ZAAK]: ok(afgerondeZaak), [DOCUMENTEN]: ok(documenten) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Hoe lang bewaart de gemeente uw gegevens?' }),
    },
    {
      naam: 'termijn-onbekend',
      beschrijving: 'Een oude zaak waarvan de termijnen niet te bepalen zijn: "onbekend" met uitleg (#505)',
      adres: `/meldingen/${oudeZaak.id}`,
      bff: {
        [`GET /api/portaal/meldingen/${oudeZaak.id}`]: ok(oudeZaak),
        [`GET /api/portaal/meldingen/${oudeZaak.id}/aanvraag`]: ok(oudeAanvraag),
        [`GET /api/portaal/meldingen/${oudeZaak.id}/documenten`]: ok(geenDocumenten),
      },
      klaar: (pagina) => pagina.getByText(/^De uiterste datum voor het besluit is voor deze aanvraag niet/),
    },
    {
      naam: 'zonder-verslag-en-documenten',
      beschrijving: 'Nog geen verslag en nog geen gedeelde documenten; een aanvraag kan pas later',
      adres,
      bff: { [AANVRAAG]: ok(nogGeenAanvraag), [ZAAK]: ok(zaakZonderVerslag), [DOCUMENTEN]: ok(geenDocumenten) },
      klaar: (pagina) => pagina.getByText('Er zijn nog geen documenten met u gedeeld.'),
    },
    {
      naam: 'aanvraag-gedaan',
      beschrijving: 'De aanvraag is gedaan: wat is aangevraagd en de uiterste beslisdatum (R-025)',
      adres,
      bff: { [ZAAK]: ok(zaak), [AANVRAAG]: ok(aanvraagGedaan), [DOCUMENTEN]: ok(documenten) },
      klaar: (pagina) => pagina.getByText(/^U heeft op 17 november 2026 hulp bij het huishouden aangevraagd/),
    },
    {
      naam: 'alsnog-instemmen',
      beschrijving:
        'Aangevraagd zonder instemming: alsnog kiezen voor het portaal, tot het besluit is vastgesteld (R-025)',
      adres,
      bff: { [ZAAK]: ok(zaak), [AANVRAAG]: ok(aanvraagZonderInstemming), [DOCUMENTEN]: ok(documenten) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ik wil berichten in dit portaal krijgen' }),
    },
    {
      naam: 'besluit-bekendgemaakt',
      beschrijving: 'Het besluit is bekendgemaakt en de melding is afgerond: de link naar de berichten (R-030)',
      adres,
      bff: {
        [ZAAK]: ok({ ...zaak, status: 'afgerond' }),
        [AANVRAAG]: ok(aanvraagMetBesluit),
        [DOCUMENTEN]: ok(documenten),
      },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Lees het besluit bij uw berichten' }),
    },
    {
      naam: 'besluit-per-post',
      beschrijving: 'Zonder instemming met het portaal: wanneer het besluit per post is verstuurd (R-030)',
      adres,
      bff: {
        [ZAAK]: ok({ ...zaak, status: 'afgerond' }),
        [AANVRAAG]: ok(aanvraagMetBesluitPerPost),
        [DOCUMENTEN]: ok(documenten),
      },
      klaar: (pagina) => pagina.getByText(/op 25 november 2026 per post naar u verstuurd/),
    },
    {
      naam: 'aanvraag-ingetrokken',
      beschrijving: 'De inwoner trok de aanvraag in: er komt geen besluit, met de link naar de bevestiging (R-048)',
      adres,
      bff: {
        [ZAAK]: ok({ ...zaak, status: 'afgerond' }),
        [AANVRAAG]: ok(aanvraagIngetrokken),
        [DOCUMENTEN]: ok(documenten),
      },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Lees de bevestiging bij uw berichten' }),
    },
    {
      naam: 'plan-al-ontvangen',
      beschrijving: 'Een persoonlijk plan is al ontvangen, na de wettelijke plangelegenheid (R-VB3)',
      adres,
      bff: { [AANVRAAG]: ok(nogGeenAanvraag), [ZAAK]: ok(zaakMetPlan), [DOCUMENTEN]: ok(documenten) },
      klaar: (pagina) => pagina.getByText(/Uw persoonlijk plan is ontvangen op/),
    },
    {
      naam: 'plan-verstuurd',
      beschrijving: 'Het persoonlijk plan is verstuurd',
      adres,
      bff: metPlan({ status: 201, lichaam: planOntvangen }),
      handeling: stuurPlan,
      klaar: (pagina) => pagina.getByRole('status').getByText('Uw persoonlijk plan is verstuurd.'),
    },
    {
      naam: 'plan-zonder-bestand',
      beschrijving: 'Plan versturen zonder bestand: een fout bij het veld',
      adres,
      bff: { [AANVRAAG]: ok(nogGeenAanvraag), [ZAAK]: ok(zaak), [DOCUMENTEN]: ok(documenten) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Plan versturen' }).click(),
      klaar: (pagina) => pagina.getByText('Kies eerst een bestand.'),
    },
    {
      naam: 'plan-geweigerd',
      beschrijving: 'De API weigert het bestand (422): alleen PDF, JPEG of PNG tot 5 MB',
      adres,
      bff: metPlan({ status: 422 }),
      handeling: stuurPlan,
      klaar: (pagina) => pagina.getByText('Alleen PDF, JPEG of PNG, hoogstens 5 MB.'),
    },
    {
      naam: 'plan-bezet',
      beschrijving: 'De melding is even bezet (503 met Retry-After): het plan is niet verstuurd',
      adres,
      bff: metPlan({ status: 503, headers: { 'Retry-After': '2' } }),
      handeling: stuurPlan,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw melding is even bezet\. Uw plan is niet verstuurd/),
    },
    {
      naam: 'plan-vorige-al-ontvangen',
      beschrijving:
        'Na een verloren antwoord een ander bestand (409): het vorige plan is ontvangen, dit nog niet (ADR-0046)',
      adres,
      bff: metPlan({ status: 409, lichaam: { reden: 'al ontvangen' } }),
      handeling: stuurPlan,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Uw vorige plan was al ontvangen/),
    },
    {
      naam: 'plan-fout',
      beschrijving: 'Het plan kon niet worden verstuurd',
      adres,
      bff: metPlan({ status: 500 }),
      handeling: stuurPlan,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw plan kon niet worden verstuurd/),
    },
    {
      naam: 'gesloten',
      beschrijving:
        'De gemeente sloot de zaak; een aanvraag kan nog, en dan gaat ze weer open (R-092 van wmo-aanvraag)',
      adres,
      bff: {
        [ZAAK]: ok(geslotenZaak),
        [AANVRAAG]: ok({ ...nogGeenAanvraag, einde: geslotenZaak.einde }),
        [DOCUMENTEN]: ok(geenDocumenten),
      },
      klaar: (pagina) => pagina.getByText(/De gemeente opent uw zaak dan weer\.$/),
    },
    {
      naam: 'doorgestuurd',
      beschrijving: 'De gemeente stuurde de aanvraag door: geen beslisdatum meer (R-091 van wmo-aanvraag)',
      adres,
      bff: {
        [ZAAK]: ok(doorgestuurdeZaak),
        [AANVRAAG]: ok(aanvraagDoorgestuurd),
        [DOCUMENTEN]: ok(geenDocumenten),
      },
      klaar: (pagina) => pagina.getByText(/hulp bij het huishouden aangevraagd\.$/),
    },
    {
      naam: 'documenten-fout',
      beschrijving: 'De melding wel, de documenten niet opgehaald',
      adres,
      bff: { [AANVRAAG]: ok(nogGeenAanvraag), [ZAAK]: ok(zaak), [DOCUMENTEN]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/De documenten konden niet worden opgehaald/),
    },
    {
      naam: 'aanvraag-fout',
      beschrijving: 'De melding wel, de aanvraag niet opgehaald: niets over of aanvragen kan',
      adres,
      bff: { [AANVRAAG]: { status: 500 }, [ZAAK]: ok(zaak), [DOCUMENTEN]: ok(documenten) },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Of u al een aanvraag heeft gedaan/),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet gevonden, of niet van u (404)',
      adres,
      bff: { [ZAAK]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Melding niet gevonden' }),
    },
    {
      naam: 'fout',
      beschrijving: 'De melding kon niet worden opgehaald',
      adres,
      bff: { [ZAAK]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/De melding kon niet worden opgehaald/),
    },
  ],
};
