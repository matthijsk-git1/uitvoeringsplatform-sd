import type { Page } from 'playwright';
import { geldend, goedgekeurd, metVoorstel, zonderInkomen } from '../../../apps/werkplek/src/voorbeelden/beleid.ts';
import { zonderBeleidErna } from '../../../apps/werkplek/src/voorbeelden/beleidsgevolgen.ts';
import { beheerder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Het beleid voor bijzondere bijstand (R-080, ADR-0052): wat er geldt en nog komt, nieuw beleid voorstellen met oud naast nieuw, en de laatste
// wijzigingen. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/BeheerBeleidScherm.test.tsx`).

const ADRES = '/beheer/inrichting/beleid';
const BELEID = `GET /api${ADRES}`;
const stand = { [BELEID]: ok(geldend), [`POST /api${ADRES}/voorstellen/gevolgen`]: ok(zonderBeleidErna) };

const openFormulier = async (pagina: Page) => {
  await pagina.getByRole('button', { name: 'Nieuw beleid voorstellen' }).click();
  return pagina.getByRole('form', { name: 'Nieuw beleid voorstellen' });
};

export const scherm: Scherm = {
  titel: 'Beleid voor bijzondere bijstand',
  wie: beheerder,
  toestanden: [
    {
      naam: 'beleid',
      beschrijving: 'Wat er geldt en tot wanneer, met de bron; onderaan de laatste wijzigingen',
      adres: ADRES,
      bff: stand,
      klaar: (pagina) => pagina.getByRole('table', { name: 'Laatste wijzigingen' }),
    },
    {
      naam: 'voorstellen-onvolledig',
      beschrijving: 'Het formulier met wat er nu geldt, zonder ingangsdag en zonder reden',
      adres: ADRES,
      bff: stand,
      async handeling(pagina) {
        const formulier = await openFormulier(pagina);
        await formulier.getByRole('radio', { name: 'Ja, een eigen bedrag' }).check();
        await formulier.getByRole('button', { name: 'Voorstel nakijken' }).click();
      },
      klaar: (pagina) => pagina.getByText('Vul een reden in.'),
    },
    {
      naam: 'voorstellen-vraag',
      beschrijving: 'De vraag vóór een voorstel: oud naast nieuw, en wat er na de laatste dag geldt',
      adres: ADRES,
      bff: stand,
      async handeling(pagina) {
        const formulier = await openFormulier(pagina);
        await formulier.getByLabel('Gaat in op').fill('2027-03-01');
        for (const [naam, waarde] of [
          ['Vrijgesteld inkomen', '110'],
          ['Draagkracht', '25,5'],
          ['Aanvraagtermijn', ''],
          ['Bron', 'Beleidsregels bijzondere bijstand maart 2027 (synthetisch)'],
          ['Waarom', 'Het college stelde de nieuwe beleidsregels vast.'],
        ] as const) {
          await formulier.getByRole('textbox', { name: naam, exact: true }).fill(waarde);
        }
        await formulier.getByRole('radio', { name: 'Ja, een eigen bedrag' }).check();
        await formulier.getByLabel('Eigen drempelbedrag').fill('100');
        await formulier.getByRole('button', { name: 'Voorstel nakijken' }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, voorstellen' }),
    },
    {
      naam: 'voorstel-open',
      beschrijving: 'Een voorstel dat op goedkeuring wacht: er kan er maar een open staan',
      adres: ADRES,
      bff: { [BELEID]: ok(metVoorstel) },
      klaar: (pagina) => pagina.getByText('Wacht op goedkeuring', { exact: false }),
    },
    {
      naam: 'goedgekeurd',
      beschrijving: 'Nieuw beleid dat is goedgekeurd en volgende maand ingaat, naast wat er nu nog geldt',
      adres: ADRES,
      bff: { [BELEID]: ok(goedgekeurd) },
      klaar: (pagina) => pagina.getByText('Goedgekeurd door', { exact: false }),
    },
    {
      naam: 'zonder-bijzondere-bijstand',
      beschrijving: 'Een gemeente die op dit platform nog geen bijzondere bijstand behandelt',
      adres: ADRES,
      bff: { [BELEID]: ok(zonderInkomen) },
      klaar: (pagina) => pagina.getByText('Bijzondere bijstand staat bij deze gemeente nog niet aan', { exact: false }),
    },
  ],
};
