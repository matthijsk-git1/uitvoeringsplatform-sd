import type { Page } from 'playwright';
import {
  bijstandsaanvraag,
  bijstandsaanvraagAangevuld,
  bijstandsaanvraagAfgewezenPerPost,
  bijstandsaanvraagBijMedewerker,
  bijstandsaanvraagDagVerbeterd,
  bijstandsaanvraagDieWacht,
  bijstandsaanvraagMetBesluit,
  bijstandsaanvraagMetBesluitVanDeRaad,
  bijstandsaanvraagMetNakomendStuk,
  bijstandsaanvraagOpPapier,
  bijstandsaanvraagZonderPortaal,
} from '../../../apps/portaal/src/voorbeelden/bijstandsaanvraag.ts';
import { besluitVanDeRaad } from '../../../apps/portaal/src/voorbeelden/bijstandsdocument.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { type Antwoord, nietGevonden, ok, type Scherm } from '../scherm.ts';

// Eén eigen aanvraag voor bijzondere bijstand, met het besluit van de Raad voor Rechtsbijstand (R-060 van inkomen) de stukken waar de gemeente
// om vroeg (R-063) en het besluit van de gemeente (R-068).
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
      naam: 'stukken-gevraagd',
      beschrijving:
        'De gemeente vroeg om twee stukken en wacht: de laatste dag om te beslissen is nog niet bekend (R-063)',
      adres,
      bff: { [AANVRAAG]: ok(bijstandsaanvraagDieWacht) },
      klaar: (pagina) => pagina.getByRole('heading', { name: 'De gemeente vraagt om stukken' }),
    },
    {
      naam: 'stukken-ontvangen',
      beschrijving:
        'Alles waar de gemeente om vroeg is binnen, en de dagen van het wachten zitten in de termijn (R-061)',
      adres,
      bff: { [AANVRAAG]: ok(bijstandsaanvraagAangevuld) },
      klaar: (pagina) => pagina.getByText('De gemeente heeft alles ontvangen waar zij om vroeg.'),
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
      naam: 'zonder-portaal',
      beschrijving: 'De inwoner koos niet voor het portaal, en kan dat nog doen tot het besluit is vastgesteld (R-060)',
      adres,
      bff: { [AANVRAAG]: ok(bijstandsaanvraagZonderPortaal) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ik wil berichten in dit portaal krijgen' }),
    },
    {
      naam: 'op-papier',
      beschrijving:
        'Een aanvraag op papier die bijna niets zei: wat er niet in stond, en wat de gemeente nog moet weten (R-097, V-I39)',
      adres,
      bff: { [AANVRAAG]: ok(bijstandsaanvraagOpPapier) },
      klaar: (pagina) => pagina.getByRole('heading', { name: 'Wat er in uw aanvraag op papier staat' }),
    },
    {
      naam: 'toegekend',
      beschrijving: 'Het besluit is bekendgemaakt: het bedrag, de berekening en hoe bezwaar kan (R-068)',
      adres,
      bff: { [AANVRAAG]: ok(bijstandsaanvraagMetBesluit) },
      klaar: (pagina) => pagina.getByRole('heading', { name: 'Zo heeft de gemeente gerekend' }),
    },
    {
      naam: 'stuk-na-het-besluit',
      beschrijving:
        'Na de toekenning kwam er een bewijs dat de inwoner geld terugkreeg; een volgend stuk kan ook (V-I34)',
      adres,
      bff: { [AANVRAAG]: ok(bijstandsaanvraagMetNakomendStuk) },
      klaar: (pagina) => pagina.getByText(/^Bewijs dat u geld terugkreeg, ontvangen op/),
    },
    {
      naam: 'afgewezen-per-post',
      beschrijving: 'Een afwijzing die per post kwam, ook hier te lezen (R-068)',
      adres,
      bff: { [AANVRAAG]: ok(bijstandsaanvraagAfgewezenPerPost) },
      klaar: (pagina) => pagina.getByText(/^De gemeente stuurde u dit besluit per post op/),
    },
    {
      naam: 'verzenddag-verbeterd',
      beschrijving:
        'De dag van verzending klopte niet: de nieuwe laatste dag voor bezwaar, en wat er eerst stond (V-I33)',
      adres,
      bff: { [AANVRAAG]: ok(bijstandsaanvraagDagVerbeterd) },
      klaar: (pagina) => pagina.getByText(/^De gemeente verbeterde deze dag op/),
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
