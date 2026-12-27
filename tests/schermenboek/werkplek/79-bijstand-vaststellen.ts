import {
  terVaststelling,
  terVaststellingAfwijzen,
  terVaststellingEerstReageren,
  terVaststellingEigenZaak,
  terVaststellingNietBehandelen,
  terVaststellingTerugvorderen,
} from '../../../apps/werkplek/src/voorbeelden/bijstandsbesluit-ter-vaststelling.ts';
import { inkomensbesluitvormer } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Een besluit over bijzondere bijstand vaststellen of terugsturen (R-068 van inkomen, ADR-0047), door de besluitvormer. Hij leest de brief met de beoordeling,
// de berekening en de documenten waar ze op rust. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/Bijstandbesluiten.test.tsx`).

const LEZEN = `GET /api/inkomen/besluiten/${terVaststelling.id}`;
const ADRES = `/bijstand/besluiten/${terVaststelling.id}`;

export const scherm: Scherm = {
  titel: 'Besluit over bijzondere bijstand vaststellen',
  wie: inkomensbesluitvormer,
  toestanden: [
    {
      naam: 'toekenning',
      beschrijving: 'Een toekenning voor een inwoner die voor het portaal koos: vaststellen maakt haar meteen bekend',
      adres: ADRES,
      bff: { [LEZEN]: ok(terVaststelling) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Vaststellen en bekendmaken' }),
    },
    {
      naam: 'bevestiging',
      beschrijving: 'De vraag vóór het vaststellen: dit is niet terug te draaien',
      adres: ADRES,
      bff: { [LEZEN]: ok(terVaststelling) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Vaststellen en bekendmaken' }).click(),
      klaar: (pagina) => pagina.getByRole('heading', { name: 'Het besluit vaststellen en bekendmaken?' }),
    },
    {
      naam: 'afwijzing-per-post',
      beschrijving: 'Een afwijzing zonder berekening en zonder documenten; de consulent verstuurt haar per post',
      adres: ADRES,
      bff: { [LEZEN]: ok(terVaststellingAfwijzen) },
      klaar: (pagina) => pagina.getByText(/^Er is niets berekend/),
    },
    {
      naam: 'niet-behandelen',
      beschrijving: 'Een voorstel om de aanvraag niet te behandelen, met de laatste dag om dat bekend te maken',
      adres: ADRES,
      bff: { [LEZEN]: ok(terVaststellingNietBehandelen) },
      klaar: (pagina) => pagina.getByText('Er is nog geen vraag beantwoord.'),
    },
    {
      naam: 'terugvorderen',
      beschrijving:
        'Een besluit na de toekenning: wat er bekend werd, wat er hoogstens terug te vorderen is, en de brief',
      adres: ADRES,
      bff: { [LEZEN]: ok(terVaststellingTerugvorderen) },
      klaar: (pagina) => pagina.getByText('Hoogstens terug te vorderen'),
    },
    {
      naam: 'terugsturen',
      beschrijving: 'Terugsturen zonder te schrijven wat er mankeert, kan niet',
      adres: ADRES,
      bff: { [LEZEN]: ok(terVaststelling) },
      handeling: async (pagina) => {
        await pagina.getByRole('button', { name: 'Terugsturen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Terugsturen naar de consulent' }).click();
      },
      klaar: (pagina) => pagina.getByText('Schrijf wat er aan het besluit mankeert.'),
    },
    {
      naam: 'eerst-reageren',
      beschrijving: 'De afwijzing rust op een gegeven van de gemeente: laat de inwoner misschien eerst reageren',
      adres: ADRES,
      bff: { [LEZEN]: ok(terVaststellingEerstReageren) },
      klaar: (pagina) => pagina.getByText('Laat de inwoner misschien eerst reageren.'),
    },
    {
      naam: 'eigen-zaak',
      beschrijving: 'De besluitvormer werkte zelf aan de aanvraag: een ander stelt vast',
      adres: ADRES,
      bff: { [LEZEN]: ok(terVaststellingEigenZaak) },
      klaar: (pagina) => pagina.getByText(/^Je werkte zelf aan deze aanvraag/),
    },
  ],
};
