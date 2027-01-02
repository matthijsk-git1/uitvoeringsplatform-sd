import { naTerugsturen } from '../../../apps/werkplek/src/voorbeelden/besluitmomenten.ts';
import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { consulentC15 } from '../../../apps/werkplek/src/voorbeelden/medewerker.ts';
import {
  afgerondeMeldingMetBewaring,
  doorgestuurdeMelding,
  geslotenMelding,
  meldingInBehandeling,
  meldingMetAanvraag,
  meldingMetOudVerslag,
  meldingNaDeTermijn,
  meldingZonderEinddatum,
  meldingZonderHulpvraag,
  nieuweMelding,
  onderzoekNogOpen,
} from '../../../apps/werkplek/src/voorbeelden/melding.ts';
import { nietGevonden, ok, PEILDATUM, type Scherm } from '../scherm.ts';

// De zaak (W2): één melding met de kop en de doelbalk, de hulpvraag, de termijnen met of het onderzoek is
// uitgevoerd (R-013) en de taken. De voorbeelden zijn die van de componenttests. Ook als het misgaat: de melding is
// niet op te halen, of oppakken wacht te lang op de melding (503, ADR-0033).
const opgepakt = `POST /api/meldingen/${nieuweMelding.id}/oppakken`;
const adres = (id: string, peildatum = PEILDATUM) => `/meldingen/${id}?peildatum=${peildatum}`;

export const scherm: Scherm = {
  titel: 'Zaak',
  wie: consulent,
  toestanden: [
    {
      naam: 'terug-naar-vandaag',
      beschrijving: 'Vanuit de gevonden zaak 2026-000550 terug naar de eerdere termijnkeuze Vandaag',
      adres: `${adres('M-550')}#werkvoorraad-vandaag`,
      bff: { 'GET /api/meldingen/M-550': ok({ ...meldingZonderHulpvraag, id: 'M-550', zaaknummer: '2026-000550' }) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Termijnen' }),
    },
    {
      naam: 'hulpvraag-taken-onderzoek-uitgevoerd',
      beschrijving:
        'In behandeling met documentmomenten, reacties op het verslag en een afgehandeld en een open correctieverzoek',
      adres: adres(meldingInBehandeling.id),
      bff: {
        [`GET /api/meldingen/${meldingInBehandeling.id}`]: ok(meldingInBehandeling),
        'GET /api/ik': ok(consulentC15),
      },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Eerst nodig' }),
    },
    {
      naam: 'gesloten',
      beschrijving:
        'De zaak is gesloten zonder besluit: dat staat bovenaan, en er loopt geen termijn (R-092 van wmo-aanvraag)',
      adres: adres(geslotenMelding.id),
      bff: { [`GET /api/meldingen/${geslotenMelding.id}`]: ok(geslotenMelding) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Bekijk waarom, of open de zaak weer' }),
    },
    {
      naam: 'doorgestuurd',
      beschrijving: 'De zaak is doorgestuurd naar wie erover gaat (R-091 van wmo-aanvraag)',
      adres: adres(doorgestuurdeMelding.id),
      bff: { [`GET /api/meldingen/${doorgestuurdeMelding.id}`]: ok(doorgestuurdeMelding) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Bekijk waarheen en waarom' }),
    },
    {
      naam: 'oud-verslag',
      beschrijving:
        'De aanvraag kwam meer dan een half jaar na het verslag: ga na of het nog klopt (R-092 van wmo-aanvraag)',
      adres: adres(meldingMetOudVerslag.id),
      bff: { [`GET /api/meldingen/${meldingMetOudVerslag.id}`]: ok(meldingMetOudVerslag) },
      klaar: (pagina) => pagina.getByText(/was het verslag ouder dan een half jaar\./),
    },
    {
      naam: 'afgehandelde-taken',
      beschrijving: 'Ook het eerdere correctieverzoek blijft te openen bij de afgehandelde taken',
      adres: adres(meldingInBehandeling.id),
      bff: {
        [`GET /api/meldingen/${meldingInBehandeling.id}`]: ok(meldingInBehandeling),
        'GET /api/ik': ok(consulentC15),
      },
      handeling: (pagina) => pagina.getByText('Afgehandelde taken (1)').click(),
      klaar: (pagina) => pagina.getByRole('table', { name: 'Afgehandelde taken bij melding 2026-000001' }),
    },
    {
      naam: 'nieuw',
      beschrijving: 'Een nieuwe melding, met de knop Oppakken',
      adres: adres(nieuweMelding.id),
      bff: { [`GET /api/meldingen/${nieuweMelding.id}`]: ok(nieuweMelding) },
      klaar: (pagina) => pagina.getByRole('button', { name: `Oppakken melding ${nieuweMelding.zaaknummer}` }),
    },
    {
      naam: 'opgepakt',
      beschrijving: 'Na het oppakken: in behandeling, met een bevestiging',
      adres: adres(nieuweMelding.id),
      bff: {
        [`GET /api/meldingen/${nieuweMelding.id}`]: (eerder) =>
          ok({ ...nieuweMelding, status: eerder.includes(opgepakt) ? 'in behandeling' : 'nieuw' }),
        [opgepakt]: ok({ id: nieuweMelding.id, status: 'in behandeling' }),
      },
      handeling: (pagina) =>
        pagina.getByRole('button', { name: `Oppakken melding ${nieuweMelding.zaaknummer}` }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText('is opgepakt'),
    },
    {
      naam: 'oppakken-even-bezet',
      beschrijving: 'Oppakken terwijl de melding even bezet is (503): niet gelukt, opnieuw proberen',
      adres: adres(nieuweMelding.id),
      bff: {
        [`GET /api/meldingen/${nieuweMelding.id}`]: ok(nieuweMelding),
        [opgepakt]: { status: 503, headers: { 'Retry-After': '2' } },
      },
      handeling: (pagina) =>
        pagina.getByRole('button', { name: `Oppakken melding ${nieuweMelding.zaaknummer}` }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText(/is niet gelukt/),
    },
    {
      naam: 'fout',
      beschrijving: 'De melding kon niet worden opgehaald',
      adres: adres(nieuweMelding.id),
      bff: { [`GET /api/meldingen/${nieuweMelding.id}`]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/kon niet worden opgehaald/),
    },
    {
      naam: 'zonder-hulpvraag',
      beschrijving: 'Zonder hulpvraag, onderzoek of taken',
      adres: adres(meldingZonderHulpvraag.id),
      bff: { [`GET /api/meldingen/${meldingZonderHulpvraag.id}`]: ok(meldingZonderHulpvraag) },
      klaar: (pagina) => pagina.getByText('Geen hulpvraag vastgelegd.'),
    },
    {
      naam: 'na-de-termijn',
      beschrijving: 'Het onderzoek is uitgevoerd na het einde van de termijn',
      adres: adres(meldingNaDeTermijn.id),
      bff: { [`GET /api/meldingen/${meldingNaDeTermijn.id}`]: ok(meldingNaDeTermijn) },
      klaar: (pagina) => pagina.getByText(/Uitgevoerd op 12 november 2026, na het einde/),
    },
    {
      naam: 'onderzoek-nog-open',
      beschrijving: 'De onderzoekstermijn is verstreken en er is nog geen verslag verstrekt',
      adres: adres(onderzoekNogOpen.id),
      bff: { [`GET /api/meldingen/${onderzoekNogOpen.id}`]: ok(onderzoekNogOpen) },
      klaar: (pagina) => pagina.getByText('verstreken, 7 dagen geleden'),
    },
    {
      naam: 'zonder-einddatum',
      beschrijving: 'De einddatum is nog niet te bepalen',
      adres: adres(meldingZonderEinddatum.id, '2027-12-27'),
      bff: { [`GET /api/meldingen/${meldingZonderEinddatum.id}`]: ok(meldingZonderEinddatum) },
      klaar: (pagina) => pagina.getByText(/feestdagentabel dekt 2028 niet volledig/),
    },
    {
      naam: 'met-aanvraag',
      beschrijving: 'Aanvraag ontvangen in het zaakverloop en beide termijnen (R-025, R-027)',
      adres: adres(meldingMetAanvraag.id, '2026-11-23'),
      bff: { [`GET /api/meldingen/${meldingMetAanvraag.id}`]: ok(meldingMetAanvraag) },
      klaar: (pagina) => pagina.getByText('beslistermijn: ruim, nog 8 dagen'),
    },
    {
      naam: 'afgerond-met-retourtaak',
      beschrijving: 'Na afronding blijft de retourtaak bereikbaar. De eerdere termijnen zijn op verzoek te bekijken.',
      adres: adres(afgerondeMeldingMetBewaring.id, '2027-02-19'),
      bff: {
        'GET /api/meldingen/M-10': ok({
          ...afgerondeMeldingMetBewaring,
          taken: [
            {
              id: 'T-6',
              soort: 'retourbericht',
              status: 'open',
              eigenaar: 'C-15',
              correctieverzoek: null,
              retourbericht: { aanleiding: 'niet verzonden', retourcodes: [] },
            },
          ],
        }),
        'GET /api/ik': ok(consulentC15),
      },
      klaar: (pagina) => pagina.getByRole('link', { name: /Open in Mijn taken/ }),
    },
    {
      naam: 'afgerond-met-bewaring',
      beschrijving:
        'Afgehandeld met een toekenning: de categorie, de grondslag, de laatste wijziging en de vroegste dag van vernietigen (R-034)',
      adres: adres(afgerondeMeldingMetBewaring.id, '2027-02-15'),
      bff: { [`GET /api/meldingen/${afgerondeMeldingMetBewaring.id}`]: ok(afgerondeMeldingMetBewaring) },
      klaar: (pagina) => pagina.getByText('8.1.1 Wmo-voorziening verstrekt'),
    },
    {
      naam: 'besluitmomenten',
      beschrijving:
        'Na afzonderlijke raadpleging staan beide aanbiedingen, de toetsmomenten en de bekendmaking in het zaakverloop',
      adres: adres(afgerondeMeldingMetBewaring.id, '2027-02-15'),
      bff: {
        'GET /api/meldingen/M-10': ok(afgerondeMeldingMetBewaring),
        'GET /api/meldingen/M-10/beschikking/momenten': ok(naTerugsturen),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Toon besluitmomenten' }).click(),
      klaar: (pagina) => pagina.getByText('Beschikking vastgesteld en bekendgemaakt'),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet gevonden of niet aan jou toegewezen',
      adres: adres('M-99'),
      bff: { 'GET /api/meldingen/M-99': nietGevonden },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
