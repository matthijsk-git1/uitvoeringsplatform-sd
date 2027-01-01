import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  groteWerkvoorraad,
  legeWerkvoorraad,
  werkvoorraad,
  werkvoorraadMetAlleTermijnstatussen,
  werkvoorraadMetBeslistermijn,
  werkvoorraadStaatStil,
  werkvoorraadWachtOp,
  werkvoorraadZonderEinddatum,
} from '../../../apps/werkplek/src/voorbeelden/werkvoorraad.ts';
import { ok, PEILDATUM, type Scherm } from '../scherm.ts';

// De werkvoorraad van de consulent: de meldingen die aan jou zijn toegewezen, met de termijn (R-001 t/m R-004).
// De voorbeelden zijn die van de componenttests. Ook als het misgaat: de lijst is niet op te halen, of oppakken
// wacht te lang op de melding (503, ADR-0033); het scherm zegt dan dat het niet gelukt is.
const LIJST = 'GET /api/werkvoorraad';
const OPPAKKEN = 'POST /api/meldingen/M-3/oppakken';
export const scherm: Scherm = {
  titel: 'Werkvoorraad',
  wie: consulent,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Vijf meldingen, elk met een andere termijnstatus',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(werkvoorraadMetAlleTermijnstatussen) },
      klaar: (pagina) => pagina.getByRole('table', { name: /Werkvoorraad/ }),
    },
    {
      naam: 'wacht-op',
      beschrijving: 'Op wie elke melding wacht en welke taken er openstaan, met een teruggestuurd besluit (R-004)',
      adres: '/?peildatum=2026-11-23',
      bff: { [LIJST]: ok(werkvoorraadWachtOp) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Bekijk besluit bij melding 2026-000012' }),
    },
    {
      naam: 'staat-stil',
      beschrijving: 'De inwoner geeft nog een aanvulling: de beslistermijn staat stil, zonder uiterste datum (R-090)',
      adres: '/?peildatum=2026-11-23',
      bff: { [LIJST]: ok(werkvoorraadStaatStil) },
      klaar: (pagina) => pagina.getByText('beslistermijn: staat stil, wacht op stukken'),
    },
    {
      naam: 'wacht-op-toetser',
      beschrijving: 'Alleen de meldingen die op de toetser wachten',
      adres: '/?peildatum=2026-11-23',
      bff: { [LIJST]: ok(werkvoorraadWachtOp) },
      async handeling(pagina) {
        await pagina.getByRole('combobox', { name: 'Wacht op' }).selectOption('toetser');
      },
      klaar: (pagina) => pagina.getByText(/^1 van 6 meldingen/),
    },
    {
      naam: 'met-uitleg',
      beschrijving: 'De uitleg bij alle termijnen, met één knop aangezet',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(werkvoorraadMetAlleTermijnstatussen) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Toon uitleg bij de termijnen' }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Verberg uitleg bij de termijnen' }),
    },
    {
      naam: 'lange-lijst',
      beschrijving: 'Vierenzestig meldingen: vijftien per pagina, hier de tweede',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(groteWerkvoorraad) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Volgende', exact: true }).click(),
      klaar: (pagina) => pagina.getByText('16 tot en met 30 van 64'),
    },
    {
      naam: 'in-behandeling-beslistermijn',
      beschrijving: 'Alleen meldingen in behandeling met een beslistermijn',
      adres: '/?peildatum=2026-11-23',
      bff: { [LIJST]: ok(werkvoorraadMetBeslistermijn) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Meer filters' }).click();
        await pagina.getByRole('combobox', { name: 'Status' }).selectOption('in behandeling');
        await pagina.getByRole('combobox', { name: 'Termijnsoort' }).selectOption('beslistermijn');
      },
      klaar: (pagina) => pagina.getByRole('link', { name: '2026-000006', exact: true }),
    },
    {
      naam: 'vandaag',
      beschrijving: 'Vandaag geselecteerd, alleen 2026-000004',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(werkvoorraadMetAlleTermijnstatussen) },
      handeling: (pagina) => pagina.getByRole('radio', { name: 'Vandaag' }).check(),
      klaar: (pagina) => pagina.getByRole('table').getByRole('link', { name: '2026-000004', exact: true }),
    },
    {
      naam: 'zoeken-in-selectie',
      beschrijving: '2026-000550 valt buiten Vandaag. De consulent kan de zoekopdracht uitbreiden',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(groteWerkvoorraad) },
      async handeling(pagina) {
        await pagina.getByRole('radio', { name: 'Vandaag' }).check();
        await pagina.getByRole('searchbox').fill('2026-000550');
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Zoek in alle meldingen' }),
    },
    {
      naam: 'zoeken-in-alle',
      beschrijving: '2026-000550 gevonden in de eigen werkvoorraad, met de mogelijkheid om Vandaag te hervatten',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(groteWerkvoorraad) },
      async handeling(pagina) {
        await pagina.getByRole('radio', { name: 'Vandaag' }).check();
        await pagina.getByRole('searchbox').fill('2026-000550');
        await pagina.getByRole('button', { name: 'Zoek in alle meldingen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('link', { name: '2026-000550', exact: true }),
    },
    {
      naam: 'lege-selectie',
      beschrijving: 'Wel meldingen toegewezen, geen met de gekozen termijnstatus',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: ok(werkvoorraad) },
      handeling: (pagina) => pagina.getByRole('radio', { name: 'Vandaag' }).check(),
      klaar: (pagina) => pagina.getByText('Geen meldingen met deze termijnstatus.', { exact: true }),
    },
    {
      naam: 'zonder-einddatum',
      beschrijving: 'De einddatum is onbekend, de uitleg blijft zichtbaar',
      adres: '/?peildatum=2027-12-13',
      bff: { [LIJST]: ok(werkvoorraadZonderEinddatum) },
      klaar: (pagina) => pagina.getByText(/feestdagentabel dekt 2028 niet volledig/),
    },
    {
      naam: 'met-beslistermijn',
      beschrijving: 'Een melding met een aanvraag: de beslistermijn loopt en de badge noemt haar (R-027)',
      adres: '/?peildatum=2026-11-23',
      bff: { 'GET /api/werkvoorraad': ok(werkvoorraadMetBeslistermijn) },
      klaar: (pagina) => pagina.getByText('beslistermijn: ruim, nog 8 dagen'),
    },
    {
      naam: 'leeg',
      beschrijving: 'Niets aan jou toegewezen',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { 'GET /api/werkvoorraad': ok(legeWerkvoorraad) },
      klaar: (pagina) => pagina.getByText('Er zijn geen open meldingen aan jou toegewezen.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De werkvoorraad kon niet worden opgehaald, met het verzoeknummer om door te geven',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: { [LIJST]: { status: 500, headers: { 'X-Verzoeknummer': '7K2M-Q9XD-4TWH' } } },
      async handeling(pagina) {
        await pagina.getByText(/verzoeknummer door aan je beheerder: 7K2M-Q9XD-4TWH/).waitFor();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/kon niet worden opgehaald/),
    },
    {
      naam: 'oppakken-even-bezet',
      beschrijving: 'Oppakken terwijl de melding even bezet is (503): niet gelukt, opnieuw proberen',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: {
        [LIJST]: ok(werkvoorraadMetAlleTermijnstatussen),
        [OPPAKKEN]: { status: 503, headers: { 'Retry-After': '2' } },
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Oppakken melding 2026-000003' }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Oppakken van melding 2026-000003 is niet gelukt/),
    },
    {
      naam: 'herladen-mislukt',
      beschrijving: 'Oppakken gelukt, opnieuw ophalen mislukt. De oude lijst is weg',
      adres: `/?peildatum=${PEILDATUM}`,
      bff: {
        [LIJST]: (eerder) => (eerder.includes(OPPAKKEN) ? { status: 500 } : ok(werkvoorraad)),
        [OPPAKKEN]: ok({ id: 'M-3', status: 'in behandeling' }),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Oppakken melding 2026-000003' }).click(),
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
