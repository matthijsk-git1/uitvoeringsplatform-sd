import type { Page } from 'playwright';
import {
  bijstandsaanvraag,
  bijstandsaanvraagBijMedewerker,
  bijstandsaanvraagMetBesluitVanDeRaad,
} from '../../../apps/portaal/src/voorbeelden/bijstandsaanvraag.ts';
import { besluitVanDeRaad } from '../../../apps/portaal/src/voorbeelden/bijstandsdocument.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { type Antwoord, nietGevonden, ok, type Scherm } from '../scherm.ts';

// Eén eigen aanvraag voor bijzondere bijstand, met het besluit van de Raad voor Rechtsbijstand (R-060 van inkomen).
const adres = `/bijstand/aanvragen/${bijstandsaanvraag.id}`;
const AANVRAAG = `GET /api/portaal/inkomen/aanvragen/${bijstandsaanvraag.id}`;
const met = (antwoord: Antwoord) => ({
  [AANVRAAG]: ok(bijstandsaanvraag),
  [`POST /api/portaal/inkomen/aanvragen/${bijstandsaanvraag.id}/documenten`]: antwoord,
});

const verstuur = (pagina: Page) => pagina.getByRole('button', { name: 'Besluit versturen' }).click();
async function kiesEnVerstuur(pagina: Page): Promise<void> {
  await pagina.getByLabel('Kies het besluit').setInputFiles({
    name: 'besluit.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7 synthetisch'),
  });
  await verstuur(pagina);
}

export const scherm: Scherm = {
  titel: 'Aanvraag voor bijzondere bijstand',
  wie: inwoner,
  toestanden: [
    {
      naam: 'aanvraag',
      beschrijving: 'De datums, wat er nu gebeurt en wat de inwoner invulde; het besluit van de Raad is er nog niet',
      adres,
      bff: { [AANVRAAG]: ok(bijstandsaanvraag) },
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Bijzondere bijstand' }),
    },
    {
      naam: 'met-besluit-van-de-raad',
      beschrijving: 'Het besluit van de Raad is ontvangen; een ander bestand kan nog',
      adres,
      bff: { [AANVRAAG]: ok(bijstandsaanvraagMetBesluitVanDeRaad) },
      klaar: (pagina) => pagina.getByText(/^Uw besluit is ontvangen op /),
    },
    {
      naam: 'bij-medewerker',
      beschrijving: 'Buiten de route en zonder berichten via het portaal: een medewerker behandelt haar (R-062)',
      adres,
      bff: { [AANVRAAG]: ok(bijstandsaanvraagBijMedewerker) },
      klaar: (pagina) => pagina.getByText(/^Een medewerker van de gemeente behandelt uw aanvraag/),
    },
    {
      naam: 'besluit-verstuurd',
      beschrijving: 'De inwoner heeft het besluit van de Raad net verstuurd',
      adres,
      bff: met({ status: 201, lichaam: besluitVanDeRaad }),
      handeling: kiesEnVerstuur,
      klaar: (pagina) => pagina.getByRole('status').getByText('Uw besluit is verstuurd.'),
    },
    {
      naam: 'geen-bestand-gekozen',
      beschrijving: 'Versturen zonder bestand: een fout bij het veld',
      adres,
      bff: { [AANVRAAG]: ok(bijstandsaanvraag) },
      handeling: verstuur,
      klaar: (pagina) => pagina.getByText('Kies eerst een bestand.'),
    },
    {
      naam: 'besluit-niet-verstuurd',
      beschrijving: 'Het bestand kon niet worden verstuurd',
      adres,
      bff: met({ status: 500 }),
      handeling: kiesEnVerstuur,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Uw bestand kon niet worden verstuurd/),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Geen eigen aanvraag, of een die niet bestaat: geen onderscheid (R-072)',
      adres,
      bff: { [AANVRAAG]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^U kunt deze aanvraag niet bekijken/),
    },
    {
      naam: 'fout',
      beschrijving: 'De aanvraag kon niet worden opgehaald',
      adres,
      bff: { [AANVRAAG]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/kon niet worden opgehaald/),
    },
  ],
};
