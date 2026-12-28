import { idVanTeam } from '../../drivers/context.ts';
import { zetInkomensteamKlaarAlsTestgegeven } from '../../drivers/database/inkomenstestgegevens.ts';
import {
  zetOudBijstandsdossierKlaarAlsTestgegeven,
  zetUitzonderingKlaarAlsTestgegeven,
} from '../../drivers/database/oud-bijstandsdossier.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { type Scherm, TESTGEBRUIKERS, url, zoekZaak } from './scherm.ts';

// De vernietigingslijst van bijzondere bijstand (R-073 van inkomen, ADR-0041). Een oordeel geldt op de echte klok: het dossier van deze run is een testgegeven van
// zes jaar geleden, in een eigen team (LES-0011). Dan de formulieren met de fouten bij de velden, ook die bij een uitgezonderd dossier (V-I35). De check legt geen oordeel vast. Leeg, een fout en
// de zinnen na een oordeel toetsen de componenttests (`apps/werkplek/src/Bijstandvernietigingslijst.test.tsx`).

const TEAM = 'Team Axe Archief bijstand';
const { inkomensteamleider } = TESTGEBRUIKERS;
/** Hoe het scherm het dossier noemt (R-051 van wmo-melding). */
let nummer = '';
let uitgezonderd = '';

export const scherm: Scherm = {
  wie: 'inkomensteamleider',
  async testgegevens() {
    await zetInkomensteamKlaarAlsTestgegeven(TEAM, inkomensteamleider.gemeente, {
      [inkomensteamleider.naam]: 'inkomensteamleider',
    });
    const dossier = await zetOudBijstandsdossierKlaarAlsTestgegeven(inkomensteamleider.gemeente, idVanTeam(TEAM));
    nummer = await zaaknummerVan(inkomensteamleider.gemeente, dossier);
    const ander = await zetOudBijstandsdossierKlaarAlsTestgegeven(
      inkomensteamleider.gemeente,
      idVanTeam(TEAM),
      'IA-oud-uitgezonderd',
    );
    await zetUitzonderingKlaarAlsTestgegeven(inkomensteamleider.gemeente, ander, '2099-06-30');
    uitgezonderd = await zaaknummerVan(inkomensteamleider.gemeente, ander);
  },
  toestanden: [
    {
      naam: 'vernietigingslijst van bijzondere bijstand: een dossier voorbij de bewaartermijn',
      async zet(pagina) {
        await pagina.goto(url('/bijstand/vernietigingslijst'));
        await zoekZaak(pagina, nummer);
        await pagina
          .getByRole('table', { name: /^Vernietigingslijst/ })
          .getByText(nummer, { exact: true })
          .waitFor();
        await pagina.getByText('Doel: bewaartermijn inkomen bewaken.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'vernietigingslijst van bijzondere bijstand: akkoord zonder verklaring over bezwaar',
      async zet(pagina) {
        await pagina.getByRole('button', { name: `Akkoord geven op het vernietigen van dossier ${nummer}` }).click();
        await pagina.getByRole('button', { name: 'Akkoord vastleggen', exact: true }).click();
        await pagina.getByText('Ga dit eerst na, en vink het dan aan.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'vernietigingslijst van bijzondere bijstand: uitzonderen zonder reden en laatste dag',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Annuleren', exact: true }).click();
        await pagina.getByRole('button', { name: `Uitzonderen: dossier ${nummer} nog niet vernietigen` }).click();
        await pagina.getByRole('button', { name: 'Dossier uitzonderen', exact: true }).click();
        await pagina.getByText('Vul in tot en met welke dag het dossier blijft.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'vernietigingslijst van bijzondere bijstand: een andere laatste dag zonder reden',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Annuleren', exact: true }).click();
        await pagina.getByRole('button', { name: `Andere laatste dag kiezen voor dossier ${uitgezonderd}` }).click();
        await pagina.getByRole('button', { name: 'Laatste dag wijzigen', exact: true }).click();
        await pagina.getByText('Schrijf waarom de laatste dag verandert.', { exact: true }).waitFor();
      },
    },
  ],
};
