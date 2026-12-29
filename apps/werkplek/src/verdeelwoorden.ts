import type { Verdeelkeuze, Verdeelsoort } from './bff/verdeelsoort';

// Hoe een team nieuwe meldingen verdeelt, in woorden (R-009, R-076). De beheerder en de teamleider lezen dezelfde.

export const VERDELING: Record<Verdeelsoort, string> = {
  caseload: 'op aantal zaken',
  geen: 'niet automatisch',
  /** Alleen nog in de laatste wijzigingen van een team. */
  wijk: 'op wijk',
};

export const VERDELING_UITLEG: Record<Verdeelkeuze, string> = {
  caseload: 'De consulent met de minste open meldingen krijgt een nieuwe melding.',
  geen: 'De teamleider wijst elke nieuwe melding toe.',
};
