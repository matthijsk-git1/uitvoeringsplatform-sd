import {
  besluitAangeboden,
  besluitAfwijzen,
  besluitBekendgemaakt,
  besluitDagVerbeterd,
  besluitInConcept,
  besluitMetAfwijking,
  besluitMetDrempelkeuze,
  besluitMetOnbekendeGegevens,
  besluitNietBehandelen,
  besluitNogTeVersturen,
  besluitStukkenUitgebleven,
  besluitTeruggestuurd,
  besluitVerouderd,
  besluitVerstuurd,
  besluitZonderToestemming,
  nogGeenBesluit,
} from '../../../apps/werkplek/src/voorbeelden/bijstandsbesluit.ts';
import { inkomensconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Het besluit op een aanvraag voor bijzondere bijstand voorbereiden, aanbieden en per post versturen (R-066 en R-068 van inkomen), door de consulent. De
// voorbeelden zijn die van de componenttests (`apps/werkplek/src/Bijstandbesluit.test.tsx`), met de brief uit het sjabloon van de API.

const LEZEN = `GET /api/inkomen/aanvragen/${nogGeenBesluit.aanvraag}/besluit`;
const ADRES = `/bijstand/aanvragen/${nogGeenBesluit.aanvraag}/besluit`;

export const scherm: Scherm = {
  titel: 'Besluit over bijzondere bijstand voorbereiden',
  wie: inkomensconsulent,
  toestanden: [
    {
      naam: 'voorstel',
      beschrijving: 'Het voorstel uit de berekening; de motivering is nog leeg en er is nog geen brief',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogGeenBesluit) },
      klaar: (pagina) => pagina.getByText('Sla een concept op om de brief te zien.'),
    },
    {
      naam: 'concept',
      beschrijving: 'Een opgeslagen concept, met de brief zoals ze wordt',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitInConcept) },
      klaar: (pagina) => pagina.getByRole('article'),
    },
    {
      naam: 'nog-onbekend',
      beschrijving: 'Een aanvraag op papier noemde niet alles: toekennen kan pas als dat bekend is (R-097)',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitMetOnbekendeGegevens) },
      klaar: (pagina) => pagina.getByText(/rekeningnummer/).first(),
    },
    {
      naam: 'zonder-antwoord-van-de-partner',
      beschrijving: 'De partner antwoordde nog niet: zonder dat antwoord geen inhoudelijk besluit (R-098)',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitZonderToestemming) },
      klaar: (pagina) => pagina.getByText(/antwoord van de partner niet bekend/),
    },
    {
      naam: 'drempelkeuze',
      beschrijving: 'De kosten komen niet boven het drempelbedrag uit: aanbieden zonder keuze en motivering kan niet',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitMetDrempelkeuze) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Ter vaststelling aanbieden' }).click(),
      klaar: (pagina) => pagina.getByText('Kies of de gemeente weigert.'),
    },
    {
      naam: 'afwijking',
      beschrijving: 'De gemeente wijkt af van haar beleid en kent meer toe dan berekend, met de reden',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitMetAfwijking) },
      klaar: (pagina) => pagina.getByLabel('Toe te kennen bedrag'),
    },
    {
      naam: 'afwijzen',
      beschrijving:
        'Een voorstel om af te wijzen op een gegeven van de gemeente: laat de inwoner misschien eerst reageren',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitAfwijzen) },
      klaar: (pagina) => pagina.getByText('Aandacht: laat de inwoner misschien eerst reageren.'),
    },
    {
      naam: 'aangeboden',
      beschrijving: 'Aangeboden: een ander stelt het vast',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitAangeboden) },
      klaar: (pagina) => pagina.getByText('Informatie: dit besluit is aangeboden.'),
    },
    {
      naam: 'teruggestuurd',
      beschrijving: 'Teruggestuurd door de besluitvormer, met de reden',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitTeruggestuurd) },
      klaar: (pagina) => pagina.getByText(/^Synthetische reden/),
    },
    {
      naam: 'verouderd',
      beschrijving: 'Een ander besluit verbruikte draagkracht: eerst opnieuw rekenen',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitVerouderd) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Naar de berekening' }),
    },
    {
      naam: 'versturen',
      beschrijving:
        'Vastgesteld, en de inwoner koos niet voor het portaal: de brief afdrukken en de verzending vastleggen',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitNogTeVersturen) },
      klaar: (pagina) => pagina.getByLabel('Dag waarop de brief is verstuurd'),
    },
    {
      naam: 'stukken-uitgebleven',
      beschrijving:
        'Een gevraagd stuk kwam niet: zonder beoordeling is niet behandelen het enige dat kan, en niemand vulde het in',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitStukkenUitgebleven) },
      klaar: (pagina) => pagina.getByText('Gevraagde stukken kwamen niet'),
    },
    {
      naam: 'niet-behandelen',
      beschrijving: 'Voorgesteld om de aanvraag niet te behandelen, met de brief',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitNietBehandelen) },
      klaar: (pagina) => pagina.getByText('Niet behandelen: bewijs van inkomen ontbreekt'),
    },
    {
      naam: 'bekendgemaakt',
      beschrijving: 'Bekendgemaakt in het portaal, met de laatste dag voor bezwaar',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitBekendgemaakt) },
      klaar: (pagina) => pagina.getByText('als bericht in het portaal'),
    },
    {
      naam: 'verzenddag-verbeteren',
      beschrijving:
        'De dag van verzending klopte niet: vóór het opslaan staat er wat het voor de termijn voor bezwaar betekent',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitVerstuurd) },
      handeling: async (pagina) => {
        await pagina.getByRole('button', { name: 'Dag van verzending verbeteren' }).click();
        await pagina.getByLabel('Dag waarop de brief echt is verstuurd').fill('2027-02-22');
        await pagina.getByLabel('Waar blijkt dat uit?').fill('Synthetisch: volgens de verzendlijst een dag eerder.');
        await pagina.getByRole('button', { name: 'Dag verbeteren', exact: true }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, verbeter de dag' }),
    },
    {
      naam: 'verzenddag-verbeterd',
      beschrijving: 'De verbeterde dag geldt, en de eerste blijft zichtbaar met waaruit het bleek',
      adres: ADRES,
      bff: { [LEZEN]: ok(besluitDagVerbeterd) },
      klaar: (pagina) => pagina.getByText('Eerder vastgelegd'),
    },
  ],
};
