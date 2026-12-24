import { MAX_DOCUMENT_BYTES, type Mediatype, MEDIATYPES } from './bff/documentinhoud';

// Documenten in woorden, voor de schermen van de Wmo en van Jeugd: de dag, het bestand, en wat het scherm zegt als het
// antwoord uitbleef of de zaak bezet was.

const TYPE: Record<Mediatype, string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
};

const dagOpmaak = new Intl.DateTimeFormat('nl-NL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Amsterdam',
});

/** De dag van een tijdstip (ISO), in Nederlandse tijd. */
export const dagVan = (tijdstip: string): string => dagOpmaak.format(new Date(tijdstip));

const MB = 1024 * 1024;
const megabytes = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 });

/**
 * De grootte zoals de consulent hem leest: onder een MB in kB, daarboven in MB met één decimaal. Een harde spatie
 * tussen getal en eenheid, zodat die in een smalle kolom bij elkaar blijven.
 */
const grootte = (bytes: number): string =>
  bytes < MB ? `${Math.max(1, Math.round(bytes / 1024))}\u00a0kB` : `${megabytes.format(bytes / MB)}\u00a0MB`;

/** Het type en de grootte, zoals "PDF, 240 kB". */
export const bestandInWoorden = (document: { mediatype: Mediatype; grootte: number }): string =>
  `${TYPE[document.mediatype]}, ${grootte(document.grootte)}`;

/** Wat er mis is met het gekozen bestand, alleen als hulp vooraf; de API beslist (413, 422). */
export function foutInBestand(bestand: File | undefined): string | undefined {
  if (bestand === undefined) return 'Kies een bestand.';
  if (bestand.size === 0) return 'Het bestand is leeg.';
  if (bestand.size > MAX_DOCUMENT_BYTES) return 'Het bestand is groter dan 5 MB.';
  // Zonder type van de browser beslist de API, aan de eerste bytes.
  if (bestand.type !== '' && !(MEDIATYPES as readonly string[]).includes(bestand.type))
    return 'Alleen PDF, JPEG of PNG.';
  return undefined;
}

/** Hoe de zaak in dit domein heet. */
export type Zaakwoord = 'melding' | 'aanvraag';

export const bezet = (zaak: Zaakwoord, wat: string, opnieuwNa: number | null): string =>
  `De ${zaak} is even bezet. Het document is niet ${wat}; probeer het ${
    opnieuwNa === null ? 'zo' : `over ${opnieuwNa} ${opnieuwNa === 1 ? 'seconde' : 'seconden'}`
  } opnieuw.`;

/**
 * Er kwam geen duidelijk antwoord (504, 502, een verbinding die wegviel): de API kan het wel gedaan hebben. Geen
 * "niet", maar "niet zeker", en de lijst opnieuw ophalen, zoals na een 409. Dat schrijft opnieuw een auditregel per
 * document; liever dat dan een tweede document dat niet weg kan, of een vrijgave die de consulent niet kent (review
 * PR #241, M1; DOC12).
 */
export const onzeker = (wat: string): string =>
  `Het is niet zeker of ${wat}: er kwam geen duidelijk antwoord. De lijst is opnieuw opgehaald; kijk daar eerst voordat je het opnieuw probeert.`;
