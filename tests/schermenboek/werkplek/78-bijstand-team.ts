import type { Page } from 'playwright';
import { geslotenBijIvo } from '../../../apps/werkplek/src/voorbeelden/gesloten-dossier.ts';
import { inkomensteamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { naarIlona } from '../../../apps/werkplek/src/voorbeelden/inkomen-toegewezen.ts';
import {
  geenInkomensteams,
  inkomensteamMetElkeTermijn,
  inkomensteams,
  inkomensteamZonderWerk,
} from '../../../apps/werkplek/src/voorbeelden/inkomensteams.ts';
import { type Antwoord, ok, type Scherm } from '../scherm.ts';

// De teamwerkvoorraad van de inkomensteamleider (R-072 van inkomen): per team de aanvragen met hun termijn, stand en consulent, zonder inwoner,
// bedrag of reden en zonder link. Hetzelfde scherm als bij Jeugd; naar een ander team kan nog niet.

const TEAMS = 'GET /api/inkomen/teams';
const TOEWIJZEN = `POST /api/inkomen/aanvragen/${naarIlona.id}/toewijzen`;

/** De lijst; na het toewijzen ligt 2027-000007 bij Ilona. */
const lijst = (eerder: readonly string[]): Antwoord =>
  ok(
    eerder.includes(TOEWIJZEN)
      ? inkomensteams.map((team) => ({
          ...team,
          aanvragen: team.aanvragen.map((a) =>
            a.id === naarIlona.id
              ? { ...a, stand: 'toegewezen', consulent: naarIlona.consulent, wachtOp: 'consulent' }
              : a,
          ),
        }))
      : inkomensteams,
  );

const toewijzen = (pagina: Page) => pagina.getByRole('form', { name: 'Aanvraag 2027-000007 toewijzen' });

export const scherm: Scherm = {
  titel: 'Teamwerkvoorraad bijzondere bijstand',
  wie: inkomensteamleider,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Eén team: 2027-000012 in behandeling bij Ivo, 2027-000007 nog niet toegewezen',
      adres: '/',
      bff: { [TEAMS]: ok(inkomensteams) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Teamwerkvoorraad bijzondere bijstand/ }),
    },
    {
      naam: 'termijnen',
      beschrijving:
        'Elke termijn: twee die lopen, één die stilstaat omdat de inwoner aan zet is, en onderaan één die besloten is en wacht op de betaling',
      adres: '/',
      bff: { [TEAMS]: ok(inkomensteamMetElkeTermijn) },
      klaar: (pagina) => pagina.getByRole('table').getByText('geen lopende termijn'),
    },
    {
      naam: 'toegewezen',
      beschrijving: '2027-000007 toegewezen aan Ilona: de bevestiging, en de lijst opnieuw opgehaald',
      adres: '/',
      bff: { [TEAMS]: lijst, [TOEWIJZEN]: ok(naarIlona) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Toewijzen aanvraag 2027-000007' }).click();
        await toewijzen(pagina).getByRole('combobox', { name: 'Consulent' }).selectOption(naarIlona.consulent);
        await toewijzen(pagina).getByRole('button', { name: 'Bevestigen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/Ilona Synthetisch/),
    },
    {
      naam: 'herverdelen',
      beschrijving: 'Het formulier onder 2027-000012: met een reden, zonder de keuze voor een ander team',
      adres: '/',
      bff: { [TEAMS]: ok(inkomensteams) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Herverdelen aanvraag 2027-000012' }).click(),
      klaar: (pagina) => pagina.getByRole('form', { name: 'Aanvraag 2027-000012 herverdelen' }),
    },
    {
      naam: 'gesloten-dossier',
      beschrijving: 'Een gesloten dossier gevonden op zaaknummer, en aan een andere consulent geven',
      adres: '/',
      bff: { [TEAMS]: ok(inkomensteams), 'GET /api/inkomen/gesloten-dossiers/2027-000007': ok(geslotenBijIvo) },
      async handeling(pagina) {
        await pagina.getByLabel('Zaaknummer van het gesloten dossier').fill('2027-000007');
        await pagina.getByRole('button', { name: 'Zoeken' }).click();
        await pagina.getByRole('button', { name: 'Aan een ander geven' }).click();
      },
      klaar: (pagina) => pagina.getByRole('form', { name: 'Aanvraag 2027-000007 herverdelen' }),
    },
    {
      naam: 'zonder-werk',
      beschrijving: 'Er liggen geen aanvragen bij het team',
      adres: '/',
      bff: { [TEAMS]: ok(inkomensteamZonderWerk) },
      klaar: (pagina) => pagina.getByText('Er liggen geen aanvragen bij jouw teams.'),
    },
    {
      naam: 'geen-team',
      beschrijving: 'Van geen team van Inkomen teamleider',
      adres: '/',
      bff: { [TEAMS]: ok(geenInkomensteams) },
      klaar: (pagina) => pagina.getByText(/^Je bent van geen enkel team van Inkomen teamleider/),
    },
  ],
};
