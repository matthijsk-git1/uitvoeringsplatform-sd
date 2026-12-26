import type { Page } from 'playwright';
import {
  bijstandAangevraagd,
  bijstandAangevraagdBijMedewerker,
} from '../../../apps/portaal/src/voorbeelden/bijstand-aangevraagd.ts';
import {
  bijstandsformulier,
  geenBijstandsformulier,
} from '../../../apps/portaal/src/voorbeelden/bijstandsformulier.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { kennisgeving } from '../../../apps/portaal/src/voorbeelden/kennisgeving.ts';
import { type Antwoord, nietGevonden, ok, type Scherm } from '../scherm.ts';

// Een inwoner vraagt bijzondere bijstand aan voor de eigen bijdrage bij een toevoeging (R-060 tot en met R-062 van inkomen).
const adres = '/bijstand/aanvragen';
const FORMULIER = 'GET /api/portaal/inkomen/formulier';
const VOORKEUR = 'GET /api/portaal/kennisgeving';

/** De inwoner koos al voor de mail; dan vraagt het formulier er niet om. */
const formulier = (aanvragen?: Antwoord) => ({
  [FORMULIER]: ok(bijstandsformulier),
  [VOORKEUR]: ok(kennisgeving),
  ...(aanvragen === undefined ? {} : { 'POST /api/portaal/inkomen/aanvragen': aanvragen }),
});

async function vulIn(pagina: Page, metWie = 'Ik woon alleen'): Promise<void> {
  await pagina.getByRole('radio', { name: metWie }).check();
  await pagina.getByRole('textbox', { name: /^Wat was uw inkomen in / }).fill('1448,05');
  await pagina.getByRole('radio', { name: 'Nee' }).check();
  await pagina.getByRole('textbox', { name: /^Op welk rekeningnummer / }).fill('NL91 ABNA 0417 1643 00');
}
const verstuur = (pagina: Page) => pagina.getByRole('button', { name: 'Aanvraag versturen' }).click();
async function vulInEnVerstuur(pagina: Page): Promise<void> {
  await vulIn(pagina);
  await verstuur(pagina);
}

export const scherm: Scherm = {
  titel: 'Bijzondere bijstand aanvragen',
  wie: inwoner,
  toestanden: [
    {
      naam: 'formulier',
      beschrijving: 'Met wie de inwoner woont, het inkomen van vorige maand, het vermogen en het rekeningnummer',
      adres,
      bff: formulier(),
      klaar: (pagina) => pagina.getByRole('group', { name: 'Met wie woont u?' }),
    },
    {
      naam: 'meer-vermogen',
      beschrijving:
        'Alleen als het vermogen boven de grens ligt, vraagt het formulier hoe hoog het is; en het e-mailadres',
      adres,
      bff: { ...formulier(), [VOORKEUR]: nietGevonden },
      async handeling(pagina) {
        await vulIn(pagina);
        await pagina.getByRole('radio', { name: 'Ja' }).check();
        await pagina.getByRole('checkbox', { name: 'Ik ontvang berichten over deze aanvraag via dit portaal' }).check();
        await pagina.getByRole('textbox', { name: 'E-mailadres (niet verplicht)' }).waitFor();
      },
      klaar: (pagina) => pagina.getByRole('textbox', { name: 'Hoe hoog is uw vermogen?' }),
    },
    {
      naam: 'niet-ingevuld',
      beschrijving: 'Versturen zonder antwoorden: een fout bij elk veld',
      adres,
      bff: formulier(),
      handeling: verstuur,
      klaar: (pagina) => pagina.getByText('Kies met wie u woont.'),
    },
    {
      naam: 'ontvangen',
      beschrijving: 'De ontvangstbevestiging met de uiterste beslisdatum, en het besluit van de Raad toevoegen',
      adres,
      bff: formulier({ status: 201, lichaam: bijstandAangevraagd }),
      handeling: vulInEnVerstuur,
      klaar: (pagina) => pagina.getByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' }),
    },
    {
      naam: 'ontvangen-bij-medewerker',
      beschrijving: 'Past de aanvraag niet in de route: een medewerker behandelt haar, zonder de reden (R-062)',
      adres,
      bff: formulier({ status: 201, lichaam: bijstandAangevraagdBijMedewerker }),
      async handeling(pagina) {
        await vulIn(pagina, 'Met mijn partner');
        await verstuur(pagina);
      },
      klaar: (pagina) => pagina.getByText(/^Een medewerker van de gemeente behandelt uw aanvraag/),
    },
    {
      naam: 'emailadres-niet-opgeslagen',
      beschrijving: 'De aanvraag is ontvangen, maar het e-mailadres kon niet worden opgeslagen',
      adres,
      bff: {
        ...formulier({ status: 201, lichaam: bijstandAangevraagd }),
        [VOORKEUR]: nietGevonden,
        'PUT /api/portaal/kennisgeving': { status: 500 },
      },
      async handeling(pagina) {
        await vulIn(pagina);
        await pagina.getByRole('checkbox', { name: 'Ik ontvang berichten over deze aanvraag via dit portaal' }).check();
        await pagina.getByRole('textbox', { name: 'E-mailadres (niet verplicht)' }).fill('naam@example.org');
        await verstuur(pagina);
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Uw e-mailadres kon niet worden opgeslagen/),
    },
    {
      naam: 'vraag-veranderd',
      beschrijving: 'Er begon een nieuwe maand terwijl het scherm openstond: de vraag over het inkomen opnieuw',
      adres,
      bff: formulier({ status: 422, lichaam: { reden: 'andere maand' } }),
      handeling: vulInEnVerstuur,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/is een vraag veranderd/),
    },
    {
      naam: 'rekeningnummer-geweigerd',
      beschrijving: 'De API weigert het rekeningnummer (422): een fout bij het veld',
      adres,
      bff: formulier({ status: 422, lichaam: { reden: 'geen geldig rekeningnummer' } }),
      handeling: vulInEnVerstuur,
      klaar: (pagina) => pagina.getByText(/^Vul een rekeningnummer \(IBAN\) in dat klopt/),
    },
    {
      naam: 'fout-bij-versturen',
      beschrijving: 'De aanvraag kon niet worden verstuurd; wat is ingevuld blijft staan',
      adres,
      bff: formulier({ status: 500 }),
      handeling: vulInEnVerstuur,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw aanvraag kon niet worden verstuurd/),
    },
    {
      naam: 'al-ontvangen',
      beschrijving: 'De eerste poging kwam aan, en daarna veranderde de inwoner nog iets (409, ADR-0046)',
      adres,
      bff: formulier({ status: 409, lichaam: { reden: 'al ontvangen' } }),
      handeling: vulInEnVerstuur,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Uw aanvraag was al ontvangen/),
    },
    {
      naam: 'niet-mogelijk',
      beschrijving: 'De gemeente neemt nu geen aanvragen via het portaal aan: geen formulier',
      adres,
      bff: { ...formulier(), [FORMULIER]: ok(geenBijstandsformulier) },
      klaar: (pagina) => pagina.getByText(/^U kunt nu niet via dit portaal bijzondere bijstand aanvragen/),
    },
    {
      naam: 'fout',
      beschrijving: 'Het formulier kon niet worden opgehaald',
      adres,
      bff: { ...formulier(), [FORMULIER]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/kon niet worden opgehaald/),
    },
  ],
};
