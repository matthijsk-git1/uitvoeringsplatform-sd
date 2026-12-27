import { uniekId } from '../../drivers/context.ts';
import { meldingenToegewezenAan } from '../../drivers/database/testgegevens-via-de-database.ts';
import { zaaknummerVan } from '../../drivers/database/zaaknummers.ts';
import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url, zoekZaak } from './scherm.ts';

/** Een van de meldingen hieronder; het scherm van één melding gebruikt hem ook. */
export const MELDING_LET_OP = 'T-let-op';

const { naam: consulent, gemeente } = TESTGEBRUIKERS.consulent;
const zonderMeldingen = TESTGEBRUIKERS['consulent en teamleider'];

/** Hoe het scherm deze melding noemt (R-051). */
const nummer = (melding: string) => zaaknummerVan(gemeente, uniekId(melding));

// De werkvoorraad van de consulent. Synthetische meldingen voor de consulent (Fatima), zo gekozen dat op de
// peildatum alle vier de termijnstatussen (R-002) op het scherm staan.
// Een lege werkvoorraad: van Hanna, die alleen voor deze check de rol consulent krijgt en in geen team consulent is.
// [A] Dan krijgt ze geen melding: verdelen, herverdelen en overdragen kiezen alleen een consulent van het team
// (R-009, R-010, ADR-0027). De testgegevens toetsen dat eerst, zodat de check niet stil op "nog niets" rekent
// (LES-0011), maar zegt welke meldingen er toch staan.
export const scherm: Scherm = {
  wie: 'consulent',
  async testgegevens(beheer) {
    await beheer.wijsMeldingToe(gemeente, 'T-ruim', '2026-11-02', consulent);
    await beheer.wijsMeldingToe(gemeente, MELDING_LET_OP, '2026-10-12', consulent);
    await beheer.wijsMeldingToe(gemeente, 'T-vandaag', '2026-10-05', consulent);
    await beheer.wijsMeldingToe(gemeente, 'T-verstreken', '2026-09-28', consulent);
    const toegewezen = await meldingenToegewezenAan(zonderMeldingen.naam);
    if (toegewezen.length > 0) {
      throw new Error(
        `De lege werkvoorraad vraagt dat aan ${zonderMeldingen.naam} niets is toegewezen, maar er staan ` +
          `${toegewezen.length} melding(en): ${toegewezen.join(', ')}`,
      );
    }
  },
  toestanden: [
    {
      naam: 'werkvoorraad met alle termijnstatussen',
      async zet(pagina) {
        await pagina.goto(url(`/?peildatum=${PEILDATUM}`));
        await pagina.getByRole('table', { name: /Werkvoorraad/ }).waitFor();
      },
    },
    {
      naam: 'werkvoorraad met de uitleg bij de termijnen en alle filters',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Toon uitleg bij de termijnen' }).click();
        await pagina.getByRole('button', { name: 'Meer filters' }).click();
        await pagina.getByRole('combobox', { name: 'Termijnsoort' }).waitFor();
      },
    },
    {
      naam: 'werkvoorraad met de termijnkeuze Vandaag',
      async zet(pagina) {
        await pagina.goto(url(`/?peildatum=${PEILDATUM}`));
        await pagina.getByRole('radio', { name: 'Vandaag' }).check();
        await zoekZaak(pagina, await nummer('T-vandaag'));
        await pagina.getByRole('link', { name: await nummer('T-vandaag'), exact: true }).waitFor();
      },
    },
    {
      naam: 'een melding zoeken die buiten Vandaag valt',
      async zet(pagina) {
        await zoekZaak(pagina, await nummer(MELDING_LET_OP));
        await pagina.getByRole('button', { name: 'Zoek in alle meldingen' }).waitFor();
      },
    },
    {
      naam: 'de gezochte melding in alle eigen meldingen',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Zoek in alle meldingen' }).click();
        await pagina.getByRole('link', { name: await nummer(MELDING_LET_OP), exact: true }).waitFor();
      },
    },
    {
      naam: 'Vandaag hervat vanuit de gevonden zaak',
      async zet(pagina) {
        await pagina.getByRole('link', { name: await nummer(MELDING_LET_OP), exact: true }).click();
        await pagina.getByRole('region', { name: 'Termijnen' }).waitFor();
        await pagina.getByRole('link', { name: 'Terug naar Vandaag' }).click();
        await pagina.getByRole('radio', { name: 'Vandaag', checked: true }).waitFor();
        await pagina.getByRole('table', { name: /Werkvoorraad/ }).waitFor();
      },
    },
    {
      naam: 'de lijst Afgerond, naast het open werk',
      async zet(pagina) {
        await pagina.goto(url(`/?peildatum=${PEILDATUM}`));
        await pagina.getByRole('link', { name: 'Afgerond', exact: true }).click();
        await pagina.getByRole('heading', { name: 'Afgeronde meldingen' }).waitFor();
      },
    },
    {
      naam: 'werkvoorraad zonder meldingen',
      wie: 'consulent en teamleider',
      async zet(pagina) {
        await pagina.goto(url(`/?peildatum=${PEILDATUM}`));
        await pagina.getByText('Er zijn geen open meldingen aan jou toegewezen.').waitFor();
      },
    },
  ],
};
