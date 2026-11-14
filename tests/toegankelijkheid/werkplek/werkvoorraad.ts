import { PEILDATUM, type Scherm, url } from './scherm.ts';

/** Een van de meldingen hieronder; het scherm van één melding gebruikt hem ook. */
export const MELDING_LET_OP = 'T-let-op';

// De werkvoorraad van de consulent. Synthetische meldingen voor Fatima, zo gekozen dat op de peildatum alle
// vier de termijnstatussen (R-002) op het scherm staan.
export const werkvoorraad: Scherm = {
  wie: 'consulent',
  async testgegevens(beheer) {
    await beheer.wijsMeldingToe('Vlietdorp', 'T-ruim', '2026-11-02', 'Fatima');
    await beheer.wijsMeldingToe('Vlietdorp', MELDING_LET_OP, '2026-10-12', 'Fatima');
    await beheer.wijsMeldingToe('Vlietdorp', 'T-vandaag', '2026-10-05', 'Fatima');
    await beheer.wijsMeldingToe('Vlietdorp', 'T-verstreken', '2026-09-28', 'Fatima');
  },
  toestanden: [
    {
      naam: 'werkvoorraad met alle termijnstatussen',
      async zet(pagina) {
        await pagina.goto(url(`/?peildatum=${PEILDATUM}`));
        await pagina.getByRole('table', { name: /Werkvoorraad/ }).waitFor();
      },
    },
  ],
};
