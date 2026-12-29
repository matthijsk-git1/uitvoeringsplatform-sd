import type { Verdeelsoort } from './bff/verdeelsoort';

// Hoe een team nieuwe meldingen verdeelt, in woorden (R-009, R-076). De beheerder en de teamleider lezen dezelfde.

export const VERDELING: Record<Verdeelsoort, string> = {
  caseload: 'op aantal zaken',
  wijk: 'op wijk',
  geen: 'niet automatisch',
};

export const VERDELING_UITLEG: Record<Verdeelsoort, string> = {
  caseload: 'De consulent met de minste open meldingen krijgt een nieuwe melding.',
  wijk: 'De consulent van de wijk krijgt een nieuwe melding. Een melding zonder wijkcode wijst de teamleider toe.',
  geen: 'De teamleider wijst elke nieuwe melding toe.',
};
