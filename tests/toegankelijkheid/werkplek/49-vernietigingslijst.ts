import { uniekId } from '../../drivers/context.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// De vernietigingslijst (R-035, ADR-0041): de teamleider ziet de afgeronde zaken van de eigen teams voorbij de
// bewaartermijn. Een oordeel geldt op de echte klok, dus zonder peildatum: de zaak van deze run is een testgegeven van
// zestien jaar geleden, in een eigen team. De teamleider ziet ook zaken van eerdere runs en scenario's; de toestand
// wacht op de zaak van deze run, niet op "de enige" (LES-0011). Dan het formulier om uit te zonderen, leeg en met de
// fouten bij de velden. De check geeft geen akkoord en zondert niet uit: de zaak blijft staan zoals ze is. Leeg, een
// fout en de zinnen na een oordeel toetsen de componenttests (`apps/werkplek/src/VernietigingslijstScherm.test.tsx`).

const TEAM = 'Team Axe Archief';
const ZAAK = 'T-archief';

const teamleider = TESTGEBRUIKERS.teamleider;
const consulent = TESTGEBRUIKERS.consulent;

/** Hoe het scherm de zaak noemt (R-051). */
const zaaknummer = () => zaaknummerVan(teamleider.gemeente, uniekId(ZAAK));

export const scherm: Scherm = {
  wie: 'teamleider',
  async testgegevens(beheer) {
    await beheer.teamBestaat(TEAM, teamleider.gemeente);
    await beheer.wordtLid(teamleider.naam, TEAM, 'teamleider');
    await beheer.afgerondeZaakUitHetVerleden(ZAAK, consulent.naam, TEAM, 16, null);
  },
  toestanden: [
    {
      naam: 'vernietigingslijst: een zaak voorbij de bewaartermijn',
      async zet(pagina) {
        await pagina.goto(url('/vernietigingslijst'));
        await pagina.getByRole('heading', { level: 1, name: 'Vernietigingslijst' }).waitFor();
        const tabel = pagina.getByRole('table', { name: /^Vernietigingslijst/ });
        await tabel.getByRole('cell', { name: await zaaknummer(), exact: true }).waitFor();
        await pagina.getByText('Doel: bewaartermijn bewaken.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'vernietigingslijst: het formulier om uit te zonderen',
      async zet(pagina) {
        await pagina
          .getByRole('button', { name: `Uitzonderen: zaak ${await zaaknummer()} nog niet vernietigen` })
          .click();
        await pagina
          .getByRole('heading', { level: 2, name: `Zaak ${await zaaknummer()} uitzonderen van vernietigen` })
          .waitFor();
        await pagina.getByLabel('Reden', { exact: true }).waitFor();
      },
    },
    {
      naam: 'vernietigingslijst: uitzonderen zonder reden en einddatum',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Zaak uitzonderen', exact: true }).click();
        await pagina.getByText('Vul een reden in.').waitFor();
        await pagina.getByText('Vul een einddatum in.').waitFor();
      },
    },
  ],
};
