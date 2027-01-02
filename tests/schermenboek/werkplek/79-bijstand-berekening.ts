import {
  draagkrachtVeranderd,
  nogGeenBerekening,
  vastgelegdeBerekening,
  verouderdeBerekening,
} from '../../../apps/werkplek/src/voorbeelden/berekening-bij-aanvraag.ts';
import { kopBekendgemaakt } from '../../../apps/werkplek/src/voorbeelden/bijstandszaakkop.ts';
import { inkomensconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  proefAllesZelfDragen,
  proefAnderePeriode,
  proefDeelZelfDragen,
  proefEerdereKostenNodig,
  proefLopendePeriode,
  proefOnderDeDrempel,
  proefVoorEenStel,
  proefZonderParameters,
} from '../../../apps/werkplek/src/voorbeelden/proefberekening.ts';
import { ok, type Scherm, type Toestand } from '../scherm.ts';

// Rekenen bij een aanvraag voor bijzondere bijstand (R-065 tot en met R-067 van inkomen): op proef, en vastleggen wat op het scherm staat. De voorbeelden
// zijn die van de componenttests (`apps/werkplek/src/Bijstandbeoordeling.test.tsx`), uitgerekend met de rekenregels van de API.

const API = `/api/inkomen/aanvragen/${nogGeenBerekening.aanvraag}`;
const LEZEN = `GET ${API}/berekening`;
const PROEF = `POST ${API}/proefberekening`;
const VASTLEGGEN = `POST ${API}/berekening`;
const ADRES = `/bijstand/aanvragen/${nogGeenBerekening.aanvraag}/berekening`;

const reken: Toestand['handeling'] = (pagina) => pagina.getByRole('button', { name: 'Rekenen', exact: true }).click();

export const scherm: Scherm = {
  titel: 'Bijzondere bijstand berekenen',
  wie: inkomensconsulent,
  toestanden: [
    {
      naam: 'leeg',
      beschrijving: 'Er is nog niets vastgelegd',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogGeenBerekening) },
      klaar: (pagina) => pagina.getByText('Er is nog niets vastgelegd.'),
    },
    {
      naam: 'proef',
      beschrijving: 'Op proef gerekend: elke stap, het voorstel, en de knop om precies dit vast te leggen',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogGeenBerekening), [PROEF]: ok(proefDeelZelfDragen) },
      handeling: reken,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Deze berekening vastleggen' }),
    },
    {
      naam: 'geen-bijstand',
      beschrijving: 'De inwoner kan de kosten zelf dragen: een voorstel om af te wijzen',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogGeenBerekening), [PROEF]: ok(proefAllesZelfDragen) },
      handeling: reken,
      klaar: (pagina) => pagina.getByText(/voorstel om af te wijzen/),
    },
    {
      naam: 'eerdere-kosten-nodig',
      beschrijving: 'De gemeente past de drempel toe en de kosten komen er niet boven: eerst de eerdere kosten',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogGeenBerekening), [PROEF]: ok(proefEerdereKostenNodig) },
      handeling: reken,
      klaar: (pagina) => pagina.getByRole('group', { name: 'Eerdere noodzakelijke kosten' }),
    },
    {
      naam: 'onder-de-drempel',
      beschrijving: 'Ook met de eerdere kosten onder de drempel: de gemeente kan weigeren, en hoeft dat niet',
      adres: ADRES,
      bff: {
        [LEZEN]: ok(nogGeenBerekening),
        [PROEF]: (eerder) => ok(eerder.includes(PROEF) ? proefOnderDeDrempel : proefEerdereKostenNodig),
      },
      async handeling(pagina) {
        await reken(pagina);
        const eerdere = pagina.getByRole('group', { name: 'Eerdere noodzakelijke kosten' });
        await eerdere.getByRole('textbox', { name: 'Bedrag' }).fill('50,00');
        await eerdere.getByRole('textbox', { name: 'Waar blijkt dat uit?' }).fill('nota van een verhuizing');
        await reken(pagina);
      },
      klaar: (pagina) => pagina.getByText(/kan daarom weigeren; dat hoeft niet/),
    },
    {
      naam: 'lopende-periode',
      beschrijving:
        'Er loopt al een draagkrachtperiode: wat ervan over is telt, en op verzoek kan de draagkracht omlaag',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogGeenBerekening), [PROEF]: ok(proefLopendePeriode) },
      handeling: reken,
      klaar: (pagina) => pagina.getByLabel('Waarom vraagt de inwoner om een lagere draagkracht?'),
    },
    {
      naam: 'andere-kosten-fout',
      beschrijving: 'Andere kosten toegevoegd zonder bedrag: de fout bij het veld, en er is niet gerekend',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogGeenBerekening) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Andere kosten toevoegen' }).click();
        await reken(pagina);
      },
      klaar: (pagina) => pagina.getByText('Vul een bedrag in, bijvoorbeeld 1.448,05.'),
    },
    {
      naam: 'niet-gerekend',
      beschrijving: 'Het beleid van de gemeente ontbreekt: geen bedrag, wel wat er mist',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogGeenBerekening), [PROEF]: ok(proefZonderParameters) },
      handeling: reken,
      klaar: (pagina) => pagina.getByText(/^Er is niet gerekend/),
    },
    {
      naam: 'voor-een-stel',
      beschrijving: 'Met een partner: één berekening met de norm voor een stel en het inkomen van beiden (R-099)',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogGeenBerekening), [PROEF]: ok(proefVoorEenStel) },
      handeling: reken,
      klaar: (pagina) => pagina.getByText('Inkomen per maand van de inwoner en de partner samen'),
    },
    {
      naam: 'andere-periode',
      beschrijving: 'Een van beiden heeft al een eigen draagkrachtperiode: het systeem rekent niet',
      adres: ADRES,
      bff: { [LEZEN]: ok(nogGeenBerekening), [PROEF]: ok(proefAnderePeriode) },
      handeling: reken,
      klaar: (pagina) => pagina.getByText(/heeft al een draagkrachtperiode die nog loopt/),
    },
    {
      naam: 'vastgelegd',
      beschrijving: 'De berekening is vastgelegd, met de gebruikte regels en bedragen open',
      adres: ADRES,
      bff: {
        [LEZEN]: ok(nogGeenBerekening),
        [PROEF]: ok(proefDeelZelfDragen),
        [VASTLEGGEN]: ok(vastgelegdeBerekening),
      },
      async handeling(pagina) {
        await reken(pagina);
        await pagina.getByRole('button', { name: 'Deze berekening vastleggen' }).click();
        await pagina.getByText('De berekening is vastgelegd als nummer 1.').waitFor();
        await pagina.getByText('Gebruikte regels en bedragen').click();
      },
      klaar: (pagina) => pagina.getByText(/^Rekenregels: /),
    },
    {
      naam: 'vastgesteld',
      beschrijving: 'Het besluit is vastgesteld: de berekening is er alleen nog om na te kijken',
      adres: ADRES,
      bff: { [LEZEN]: ok({ ...vastgelegdeBerekening, zaakkop: kopBekendgemaakt }) },
      klaar: (pagina) => pagina.getByText('Het besluit is vastgesteld.'),
    },
    {
      naam: 'verouderd',
      beschrijving: 'Na het vastleggen veranderde er iets: dat staat erbij, en de berekening blijft staan',
      adres: ADRES,
      bff: { [LEZEN]: ok(verouderdeBerekening) },
      klaar: (pagina) => pagina.getByText('Deze berekening is verouderd.'),
    },
    {
      naam: 'draagkracht-veranderd',
      beschrijving: 'Een ander besluit verbruikte daarna draagkracht: hoeveel er nog over is, en waar het bleef',
      adres: ADRES,
      bff: { [LEZEN]: ok(draagkrachtVeranderd) },
      klaar: (pagina) => pagina.getByText(/verbruikte een ander besluit draagkracht/),
    },
  ],
};
