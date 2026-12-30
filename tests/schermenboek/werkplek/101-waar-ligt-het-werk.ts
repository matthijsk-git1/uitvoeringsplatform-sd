import { consulentEnTeamleider, teamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  stappenVanEenTeam,
  stappenVanTweeTeams,
  stappenZonderTeam,
} from '../../../apps/werkplek/src/voorbeelden/stappen.ts';
import {
  bijDeAanbieder,
  inOnderzoek,
  niemandWacht,
  veelBijDeInwoner,
} from '../../../apps/werkplek/src/voorbeelden/zaken-in-stap.ts';
import { ok, PEILDATUM, type Scherm } from '../scherm.ts';

// Waar ligt het werk (R-083, ADR-0053): het tweede tabblad van de teamwerkvoorraad, met per team en per stap hoeveel zaken er liggen en hoelang
// de langst wachtende. Een stap openen toont de zaken, zonder de naam van de consulent.

const STAPPEN = 'GET /api/teamwerkvoorraad/stappen';
const adres = `/team/waar-ligt-het-werk?peildatum=${PEILDATUM}`;
const inStap = (stap: string) => ({
  adres: `/team/waar-ligt-het-werk/noord/${stap}?peildatum=${PEILDATUM}`,
  route: `GET /api/teams/noord/stappen/${stap}`,
});
const onderzoek = inStap('onderzoek');
const aanvraag = inStap('aanvraag');
const antwoord = inStap('antwoord');
const toetsen = inStap('toetsen');

export const scherm: Scherm = {
  titel: 'Teamwerkvoorraad, waar ligt het werk',
  wie: teamleider,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Eén team: per stap wie aan zet is, hoeveel zaken er liggen en hoelang de langst wachtende',
      adres,
      bff: { [STAPPEN]: ok(stappenVanEenTeam) },
      klaar: (pagina) => pagina.getByRole('table', { name: 'Team Noord', exact: true }),
    },
    {
      naam: 'twee-teams',
      beschrijving: 'Twee teams bij een gemeente die niet toetst: een tabel per team, zonder de stap Toetsen',
      wie: consulentEnTeamleider,
      adres,
      bff: { [STAPPEN]: ok(stappenVanTweeTeams) },
      klaar: (pagina) => pagina.getByRole('table', { name: 'Team Zuid', exact: true }),
    },
    {
      naam: 'zonder-team',
      beschrijving: 'Teamleider van geen enkel team',
      adres,
      bff: { [STAPPEN]: ok(stappenZonderTeam) },
      klaar: (pagina) => pagina.getByText('Je bent van geen enkel team de teamleider.'),
    },
    {
      naam: 'fout',
      beschrijving: 'De API is niet bereikbaar',
      adres,
      bff: { [STAPPEN]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
    {
      naam: 'zaken-in-een-stap',
      beschrijving: 'Drie zaken in onderzoek, de langst wachtende bovenaan: nummer, dagen en termijn, geen naam',
      adres: onderzoek.adres,
      bff: { [onderzoek.route]: ok(inOnderzoek) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Zaken in deze stap/ }),
    },
    {
      naam: 'wacht-op-de-aanbieder',
      beschrijving: 'Een afgeronde zaak waar nog geen antwoord van de aanbieder is: er loopt geen termijn',
      adres: antwoord.adres,
      bff: { [antwoord.route]: ok(bijDeAanbieder) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Zaken in deze stap/ }),
    },
    {
      naam: 'lange-lijst',
      beschrijving: 'Achttien zaken die op een aanvraag van de inwoner wachten, vijftien per pagina',
      adres: aanvraag.adres,
      bff: { [aanvraag.route]: ok(veelBijDeInwoner) },
      klaar: (pagina) => pagina.getByText('1 tot en met 15 van 18'),
    },
    {
      naam: 'stap-leeg',
      beschrijving: 'Sinds de teamleider de aantallen zag, is de laatste zaak verder gegaan',
      adres: toetsen.adres,
      bff: { [toetsen.route]: ok(niemandWacht) },
      klaar: (pagina) => pagina.getByText('Er liggen geen zaken meer in deze stap.'),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Een team waar je geen teamleider van bent',
      adres: onderzoek.adres,
      bff: { [onderzoek.route]: { status: 404 } },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
