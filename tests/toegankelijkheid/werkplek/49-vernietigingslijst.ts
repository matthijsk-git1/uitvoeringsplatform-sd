import { type Scherm, url } from './scherm.ts';

// De vernietigingslijst (R-035, ADR-0041): de teamleider ziet de afgeronde zaken van de eigen teams voorbij de
// bewaartermijn. Een zaak komt pas na jaren op de lijst, en een oordeel geldt op de echte klok: de toestand rekent
// daarom niet op een lege of een gevulde lijst (LES-0011), alleen op het scherm met de kop en de doelbalk.

export const scherm: Scherm = {
  wie: 'teamleider',
  toestanden: [
    {
      naam: 'vernietigingslijst: de lijst van vandaag',
      async zet(pagina) {
        await pagina.goto(url('/vernietigingslijst'));
        await pagina.getByRole('heading', { level: 1, name: 'Vernietigingslijst' }).waitFor();
        await pagina.getByText('Doel: bewaartermijn bewaken.', { exact: true }).waitFor();
        await pagina.getByText('Bezig met laden…').waitFor({ state: 'detached' });
      },
    },
  ],
};
