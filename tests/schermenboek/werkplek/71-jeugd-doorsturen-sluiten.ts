import type { Page } from 'playwright';
import { jeugdconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { jeugddoorstuurbrief, jeugdsluitbrief } from '../../../apps/werkplek/src/voorbeelden/jeugdeindebrief.ts';
import {
  jeugdaanvraagDoorgestuurd,
  jeugdeindeBesluitAangeboden,
  jeugdeindeMogelijk,
  jeugdeindeWoontElders,
  jeugdzaakDubbelGesloten,
  jeugdzaakNaOverlijden,
} from '../../../apps/werkplek/src/voorbeelden/jeugdzaakeinde.ts';
import { nietGevonden, ok, type Scherm } from '../scherm.ts';

// Een aanvraag jeugdhulp doorsturen, of de zaak sluiten zonder besluit en weer openen (R-095 en R-096 van jeugd; ADR-0055). De voorbeelden zijn die van de
// componenttests.
const adres = '/jeugd/aanvragen/JA-1/einde';
const EINDE = 'GET /api/jeugd/aanvragen/JA-1/einde';
const SLUITEN = 'POST /api/jeugd/aanvragen/JA-1/sluiten-zonder-besluit';
const BRIEF = 'POST /api/jeugd/aanvragen/JA-1/einde/brief';

async function sluitAlsDubbel(pagina: Page): Promise<void> {
  await pagina.getByRole('radio', { name: 'Er loopt al een zaak over hetzelfde' }).check();
  await pagina.getByLabel('Zaaknummer van de zaak die doorloopt').fill('2026-000999');
  await pagina.getByRole('button', { name: 'Zaak sluiten' }).click();
  await pagina.getByRole('button', { name: 'Ja, sluit de zaak' }).click();
}

export const scherm: Scherm = {
  titel: 'Doorsturen of sluiten, jeugdhulp',
  wie: jeugdconsulent,
  toestanden: [
    {
      naam: 'mogelijk',
      beschrijving:
        'Doorsturen of sluiten; naar een andere gemeente kan pas als het kind volgens de vastlegging daar woont',
      adres,
      bff: { [EINDE]: ok(jeugdeindeMogelijk) },
      klaar: (pagina) => pagina.getByText(/^Naar een andere gemeente kan pas/),
    },
    {
      naam: 'doorsturen-bevestigen',
      beschrijving: 'Naar wie, wanneer en waarom, met de vraag en het gevolg (R-095)',
      adres,
      bff: { [EINDE]: ok(jeugdeindeWoontElders) },
      handeling: async (pagina) => {
        await pagina.getByRole('radio', { name: 'Een andere gemeente' }).check();
        await pagina.getByLabel('Naam van de gemeente of instantie').fill('Gemeente Heuvelstad');
        await pagina.getByLabel('Dag waarop je doorstuurde').fill('2027-02-10');
        await pagina.getByLabel('Waarom stuurde je door?').fill('Synthetisch: uw kind woont sinds 1 februari daar.');
        await pagina.getByRole('button', { name: 'Doorsturen vastleggen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, leg het doorsturen vast' }),
    },
    {
      naam: 'besluit-bij-een-ander',
      beschrijving: 'Het besluit ligt bij de besluitvormer: doorsturen kan dan niet, sluiten wel',
      adres,
      bff: { [EINDE]: ok(jeugdeindeBesluitAangeboden) },
      klaar: (pagina) => pagina.getByText(/Doorsturen kan dan niet/),
    },
    {
      naam: 'andere-zaak-niet-gevonden',
      beschrijving: 'Het nummer is niet van een zaak over dit kind (422): wat er mis is bij het veld (R-096)',
      adres,
      bff: {
        [EINDE]: ok(jeugdeindeMogelijk),
        [SLUITEN]: { status: 422, lichaam: { reden: 'andere zaak niet gevonden' } },
      },
      handeling: sluitAlsDubbel,
      klaar: (pagina) => pagina.getByText(/^Met dit nummer is geen andere zaak/),
    },
    {
      naam: 'sluiten-bevestigen',
      beschrijving: 'Het kind is overleden: er gaat niets meer uit, en dat staat bij de vraag (R-096)',
      adres,
      bff: { [EINDE]: ok(jeugdeindeMogelijk) },
      handeling: async (pagina) => {
        await pagina.getByRole('radio', { name: 'Het kind is overleden' }).check();
        await pagina.getByRole('button', { name: 'Zaak sluiten' }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, sluit de zaak' }),
    },
    {
      naam: 'gezagsbron-zwijgt',
      beschrijving: 'De gezagsbron antwoordt niet (422): er is niets gesloten, en de consulent probeert het later weer',
      adres,
      bff: {
        [EINDE]: ok(jeugdeindeMogelijk),
        [SLUITEN]: { status: 422, lichaam: { reden: 'gezagsbron niet bereikbaar' } },
      },
      handeling: sluitAlsDubbel,
      klaar: (pagina) => pagina.getByText(/^De zaak is niet gesloten\./),
    },
    {
      naam: 'gesloten',
      beschrijving: 'Na een overlijden gesloten: er gaat niets uit, en de zaak kan weer open',
      adres,
      bff: { [EINDE]: ok(jeugdzaakNaOverlijden) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Zaak weer openen' }),
    },
    {
      naam: 'gesloten-brief',
      beschrijving: 'Als dubbel gesloten, met wat er eerder gebeurde en de bevestiging om af te drukken',
      adres,
      bff: { [EINDE]: ok(jeugdzaakDubbelGesloten), [BRIEF]: ok(jeugdsluitbrief) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'Uw zaak is gesloten' }),
    },
    {
      naam: 'doorgestuurd',
      beschrijving: 'Doorgestuurd: naar wie, wanneer en waarom; er kan niets meer',
      adres,
      bff: { [EINDE]: ok(jeugdaanvraagDoorgestuurd) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Doorgestuurd' }),
    },
    {
      naam: 'doorgestuurd-brief',
      beschrijving: 'Zonder instemming met het portaal: de bevestiging van het doorsturen om af te drukken',
      adres,
      bff: {
        [EINDE]: ok({
          ...jeugdaanvraagDoorgestuurd,
          doorsturing: jeugdaanvraagDoorgestuurd.doorsturing && {
            ...jeugdaanvraagDoorgestuurd.doorsturing,
            kanaal: 'post',
          },
        }),
        [BRIEF]: ok(jeugddoorstuurbrief),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'Uw aanvraag voor jeugdhulp is doorgestuurd' }),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'De aanvraag is er niet, of is van een ander (404)',
      adres,
      bff: { [EINDE]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
