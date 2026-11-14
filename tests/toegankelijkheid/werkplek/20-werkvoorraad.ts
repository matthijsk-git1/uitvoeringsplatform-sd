import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

/** Een van de meldingen hieronder; het scherm van één melding gebruikt hem ook. */
export const MELDING_LET_OP = 'T-let-op';

const { naam: consulent, gemeente } = TESTGEBRUIKERS.consulent;

// De werkvoorraad van de consulent. Synthetische meldingen voor de consulent (Fatima), zo gekozen dat op de
// peildatum alle vier de termijnstatussen (R-002) op het scherm staan.
export const scherm: Scherm = {
  wie: 'consulent',
  async testgegevens(beheer) {
    await beheer.wijsMeldingToe(gemeente, 'T-ruim', '2026-11-02', consulent);
    await beheer.wijsMeldingToe(gemeente, MELDING_LET_OP, '2026-10-12', consulent);
    await beheer.wijsMeldingToe(gemeente, 'T-vandaag', '2026-10-05', consulent);
    await beheer.wijsMeldingToe(gemeente, 'T-verstreken', '2026-09-28', consulent);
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
