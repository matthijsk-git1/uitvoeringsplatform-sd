import {
  allesNagegaan,
  betalenLoopt,
  nogKoppelen,
  nogNagaan,
  nogNietBekend,
} from '../../../apps/werkplek/src/voorbeelden/betaalstop.ts';
import { uitkeringsadministrateur } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Het betalen van bijzondere bijstand na een herstel uit een back-up (R-069 van inkomen, ADR-0049): betalingen koppelen en nagaan, en het betalen weer
// aanzetten. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/Bijstandbetaalstop.test.tsx`).

const STOP = 'GET /api/inkomen/betaalstop';
const ADRES = '/bijstand/betaalstop';

export const scherm: Scherm = {
  titel: 'Betalen na een herstel',
  wie: uitkeringsadministrateur,
  toestanden: [
    {
      naam: 'nagaan',
      beschrijving: 'Een betaling waarvan het besluit er niet meer is, met de vraag of ze is uitgezocht',
      adres: ADRES,
      bff: { [STOP]: ok(nogNagaan) },
      handeling: (pagina) => pagina.getByRole('button', { name: /^Nagegaan: Kees/ }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, ik ging haar na' }),
    },
    {
      naam: 'koppelen',
      beschrijving: 'De hele database was weg: bij welke aanvraag hoort een gevonden betaling',
      adres: ADRES,
      bff: { [STOP]: ok(nogKoppelen) },
      handeling: (pagina) => pagina.getByRole('button', { name: /^Aanvraag kiezen: Kees/ }).click(),
      klaar: (pagina) => pagina.getByRole('form', { name: 'Aanvraag kiezen' }),
    },
    {
      naam: 'hervatten',
      beschrijving: 'Alles is nagegaan; het betalen kan weer aan',
      adres: ADRES,
      bff: { [STOP]: ok(allesNagegaan) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Betalen weer aanzetten' }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, weer aanzetten' }),
    },
    {
      naam: 'nog-niet-bekend',
      beschrijving: 'Het systeem heeft het financiële systeem nog niet uitgelezen',
      adres: ADRES,
      bff: { [STOP]: ok(nogNietBekend) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Eerst nodig' }),
    },
    {
      naam: 'loopt',
      beschrijving: 'Het betalen loopt gewoon',
      adres: ADRES,
      bff: { [STOP]: ok(betalenLoopt) },
      klaar: (pagina) => pagina.getByText('Het betalen loopt. Er is niets na te gaan.'),
    },
  ],
};
