import { type Scherm, url } from './scherm.ts';

// Een adres van een scherm waarvoor de medewerker de rol niet heeft (AUD-058). De werkplek vraagt de API dan niets.
export const scherm: Scherm = {
  wie: 'consulent',
  toestanden: [
    {
      naam: 'geen rol voor dit scherm',
      async zet(pagina) {
        await pagina.goto(url('/vernietigingslijst'));
        await pagina.getByRole('heading', { level: 1, name: 'Geen toegang tot dit scherm' }).waitFor();
      },
    },
  ],
};
