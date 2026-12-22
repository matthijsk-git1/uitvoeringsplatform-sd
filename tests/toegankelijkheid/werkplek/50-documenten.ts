import { uniekId } from '../../drivers/context.ts';
import { deelDocumentAlsTestgegeven } from '../../drivers/database/testgegevens-via-de-database.ts';
import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// De documenten bij een melding (W5; R-018). Twee meldingen van Fatima: één met een vrijgegeven document als
// testgegeven (alleen de rij, zonder object; de check volgt de link niet), en één zonder documenten, waarop de
// check via het formulier een synthetische PDF toevoegt en die vrijgeeft, langs de echte BFF, API en objectopslag.
// Elke run heeft eigen meldingen (uniekId), dus de check rekent niet op "nog niets" bij Fatima (LES-0011). De
// meldingen pas opvragen in de toestand, als het scenario er is.

const MET_DOCUMENT = 'T-documenten-gedeeld';
const LEEG = 'T-documenten-leeg';

const { naam: consulent, gemeente } = TESTGEBRUIKERS.consulent;

/** Een synthetisch bestand: de eerste bytes van een PDF en verzonnen tekst, geen persoonsgegevens. */
const PDF = Buffer.from('%PDF-1.4\n% Synthetisch testdocument voor de toegankelijkheidscheck\n%%EOF\n');
const OMSCHRIJVING = 'Synthetisch: offerte drempelhulp';

const adres = (melding: string) => url(`/meldingen/${uniekId(melding)}/documenten?peildatum=${PEILDATUM}`);

export const scherm: Scherm = {
  wie: 'consulent',
  async testgegevens(beheer) {
    await beheer.wijsMeldingToe(gemeente, MET_DOCUMENT, '2026-10-19', consulent);
    await deelDocumentAlsTestgegeven(gemeente, uniekId(MET_DOCUMENT));
    await beheer.wijsMeldingToe(gemeente, LEEG, '2026-11-02', consulent);
  },
  toestanden: [
    {
      naam: 'zaakverloop met toevoeging en vrijgave van een document',
      async zet(pagina) {
        await pagina.goto(url(`/meldingen/${uniekId(MET_DOCUMENT)}?peildatum=${PEILDATUM}`));
        const verloop = pagina.getByRole('region', { name: 'Zaakverloop' });
        await verloop.getByText('Document toegevoegd', { exact: true }).waitFor();
        await verloop.getByText('Document vrijgegeven aan de inwoner', { exact: true }).waitFor();
      },
    },
    {
      naam: 'documenten met een vrijgegeven document',
      async zet(pagina) {
        await pagina.goto(adres(MET_DOCUMENT));
        await pagina.getByRole('table').getByRole('link', { name: 'traplift' }).waitFor();
      },
    },
    {
      naam: 'documenten, nog geen, met het formulier',
      async zet(pagina) {
        await pagina.goto(adres(LEEG));
        await pagina.getByText('Er zijn nog geen documenten bij deze melding.').waitFor();
      },
    },
    {
      naam: 'documenten, formulier zonder invoer',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Document toevoegen' }).click();
        await pagina.getByText('Kies een bestand.').waitFor();
      },
    },
    {
      naam: 'documenten, na het toevoegen',
      async zet(pagina) {
        await pagina
          .getByLabel('Bestand')
          .setInputFiles({ name: 'offerte.pdf', mimeType: 'application/pdf', buffer: PDF });
        await pagina.getByRole('group', { name: 'Soort' }).getByLabel('Offerte').check();
        await pagina.getByRole('group', { name: 'Herkomst' }).getByLabel('Externe partij').check();
        await pagina.getByLabel('Omschrijving van het document').fill(OMSCHRIJVING);
        await pagina.getByRole('button', { name: 'Document toevoegen' }).click();
        await pagina.getByRole('status').getByText('is toegevoegd').waitFor();
      },
    },
    {
      naam: 'documenten, vrijgeven bevestigen',
      async zet(pagina) {
        await pagina.getByRole('button', { name: `Vrijgeven: ${OMSCHRIJVING}` }).click();
        await pagina.getByRole('region', { name: 'Vrijgeven aan de inwoner' }).waitFor();
      },
    },
    {
      naam: 'documenten, na het vrijgeven',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, vrijgeven' }).click();
        await pagina.getByRole('status').getByText('is vrijgegeven aan de inwoner').waitFor();
      },
    },
    {
      naam: 'documenten, melding niet gevonden',
      async zet(pagina) {
        await pagina.goto(url('/meldingen/bestaat-niet/documenten'));
        await pagina.getByRole('alert').waitFor();
      },
    },
  ],
};
