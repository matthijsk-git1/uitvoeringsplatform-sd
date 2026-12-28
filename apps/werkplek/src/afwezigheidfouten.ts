import type { Handeling } from './bff/handeling';

// Welke reden van een 422 bij afwezigheid bij welk veld hoort, en in welke woorden (R-009, AUD-069). De API geeft de fout als vaste waarde in
// `reden`; `afwezigheidfouten.test.ts` legt ze naast de code van de API.

export type Afwezigheidveld = 'medewerker' | 'van' | 'totEnMet';

const FOUT_BIJ_AFWEZIGHEID: Readonly<Record<string, { veld: Afwezigheidveld; tekst: string }>> = {
  'medewerker ontbreekt': { veld: 'medewerker', tekst: 'Kies een consulent.' },
  'begindatum klopt niet': { veld: 'van', tekst: 'Vul de eerste dag in.' },
  'einddatum klopt niet': { veld: 'totEnMet', tekst: 'Vul een datum in die bestaat, of laat dit leeg.' },
  'einddatum voor begindatum': { veld: 'totEnMet', tekst: 'De laatste dag ligt voor de eerste. Kies een latere dag.' },
  'einddatum is al voorbij': { veld: 'totEnMet', tekst: 'Deze dag is al voorbij. Kies vandaag of een latere dag.' },
  'valt samen met een andere afwezigheid': {
    veld: 'totEnMet',
    tekst: 'In deze periode staat al een afwezigheid van deze consulent. Wijzig die, of kies andere dagen.',
  },
};

/** Het veld en de tekst voor de reden van een 422, of undefined bij een onbekende reden. */
export const foutBijAfwezigheid = (reden: string): { veld: Afwezigheidveld; tekst: string } | undefined =>
  Object.hasOwn(FOUT_BIJ_AFWEZIGHEID, reden) ? FOUT_BIJ_AFWEZIGHEID[reden] : undefined;

/** Wat het scherm zegt bij een weigering die niet bij een veld hoort. */
export function weigeringBijAfwezigheid(
  uitkomst: Exclude<Handeling<unknown>, { soort: 'gedaan' }> | undefined,
): string {
  const nietGedaan = 'Er is niets veranderd';
  switch (uitkomst?.soort) {
    case 'niet gevonden':
      return `${nietGedaan}: je bent geen teamleider (meer) van dit team, de consulent zit niet (meer) in het team, of de afwezigheid is er niet meer.`;
    case 'bezet': {
      const over = uitkomst.opnieuwNa;
      return `${nietGedaan}: een ander wijzigt net iets bij deze consulent. Probeer het ${
        over === null ? 'zo' : `over ${over} ${over === 1 ? 'seconde' : 'seconden'}`
      } opnieuw.`;
    }
    case 'onzeker':
      return 'Het is niet zeker of het is gelukt: er kwam geen duidelijk antwoord. Kijk in de lijst voordat je het opnieuw probeert.';
    default:
      return `${nietGedaan}. Probeer het opnieuw.`;
  }
}
