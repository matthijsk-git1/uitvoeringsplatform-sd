import type { Jeugdhandeling } from './bff/jeugdhandeling';

// Wat het scherm zegt als de API een handeling van de jeugdconsulent weigert: bij het veld (422), of boven de zaak (409,
// 503, geen duidelijk antwoord). De API geeft een vaste `reden` (ADR-0028, aanvulling 2026-12-04); een reden die hier niet
// staat, wordt een algemene zin, geen verkeerde.

export type Veldnaam = 'uitkomst' | 'dag' | 'manier' | 'reden';
export interface Veldfout {
  veld: Veldnaam;
  tekst: string;
}

const VELDFOUTEN: Readonly<Record<string, Veldfout>> = {
  'uitkomst ontbreekt': { veld: 'uitkomst', tekst: 'Kies een uitkomst.' },
  'onbekende uitkomst': { veld: 'uitkomst', tekst: 'Kies een uitkomst uit de lijst.' },
  'dag ontbreekt': { veld: 'dag', tekst: 'Vul de dag van het contact in.' },
  'dag ongeldig': { veld: 'dag', tekst: 'Vul een bestaande dag in.' },
  'dag in de toekomst': { veld: 'dag', tekst: 'De dag ligt in de toekomst. Vul de dag in waarop het contact was.' },
  'dag voor de aanvraag': {
    veld: 'dag',
    tekst: 'De dag ligt voor de aanvraag. Contact van daarvoor ging niet over deze aanvraag.',
  },
  'manier ontbreekt': { veld: 'manier', tekst: 'Kies hoe het contact was.' },
  'onbekende manier': { veld: 'manier', tekst: 'Kies een manier uit de lijst.' },
  'reden ontbreekt': { veld: 'reden', tekst: 'Kies een reden.' },
  'onbekende reden': { veld: 'reden', tekst: 'Kies een reden uit de lijst.' },
};

const uit = <W>(tabel: Readonly<Record<string, W>>, reden: string): W | undefined =>
  Object.hasOwn(tabel, reden) ? tabel[reden] : undefined;

export const veldfoutBij = (reden: string): Veldfout | undefined => uit(VELDFOUTEN, reden);

const STAND_PAST_NIET: Readonly<Record<string, string>> = {
  'nog niet opgepakt': 'Pak de aanvraag eerst op.',
  'al geblokkeerd': 'De aanvrager was al geblokkeerd.',
  'geen blokkade': 'Er was geen blokkade meer.',
  'beoordeling veranderd':
    'De beoordeling is intussen in een ander scherm opgeslagen. Kopieer wat je hier schreef en vernieuw de pagina.',
};

/** Wat er bij een weigering niet gedaan is, zoals "De uitkomst is niet vastgelegd". */
export function weigering(
  aanvraag: string,
  uitkomst: Exclude<Jeugdhandeling<unknown>, { soort: 'gedaan' } | { soort: 'ongeldig' }>,
  nietGedaan: string,
): string {
  switch (uitkomst.soort) {
    case 'niet gevonden':
      return `Aanvraag ${aanvraag} is niet (meer) aan jou toegewezen. ${nietGedaan}.`;
    case 'past niet':
      return `${nietGedaan}. ${uit(STAND_PAST_NIET, uitkomst.reden) ?? 'De aanvraag is intussen veranderd.'}`;
    case 'bezet':
      return `${nietGedaan}: de aanvraag is even bezet. Probeer het ${
        uitkomst.opnieuwNa === null
          ? 'zo'
          : `over ${uitkomst.opnieuwNa} ${uitkomst.opnieuwNa === 1 ? 'seconde' : 'seconden'}`
      } opnieuw.`;
    case 'onzeker':
      return 'Het is niet zeker of het is gelukt: er kwam geen duidelijk antwoord. Kijk eerst wat er bij de aanvraag staat voordat je het opnieuw probeert.';
  }
}
