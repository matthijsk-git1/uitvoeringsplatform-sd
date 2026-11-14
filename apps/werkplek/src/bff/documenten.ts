import { z } from 'zod';
import { BffFout, CSRF, json } from './basis';

// De documenten bij een melding (W5; R-018, ADR-0030): de lijst, toevoegen, ophalen als bijlage en vrijgeven aan
// de inwoner. De schema's volgen precies wat de API geeft (`DocumentVoorDeConsulent` in
// apps/api/src/wmo-melding/application/documenten-consulent.ts). De inhoud van een document komt nooit in de
// werkplek terug: toevoegen stuurt hem als base64 en ophalen is een gewone link; de browser slaat het bestand op
// (DOC5). Geen inhoud in browseropslag of in een log.

/** De soorten en herkomsten die de API kent (`apps/api/src/wmo-melding/domain/document.ts`); de API toetst ze. */
export const DOCUMENTSOORTEN = ['medisch advies', 'offerte', 'persoonlijk plan', 'overig'] as const;
export const HERKOMSTEN = ['inwoner', 'consulent', 'externe partij'] as const;
export const MEDIATYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;

/** De grenzen van de API (R-018), hier alleen om vooraf te helpen; de API beslist. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const MAX_OMSCHRIJVING = 200;

export const documentSchema = z.object({
  id: z.string(),
  melding: z.string(),
  soort: z.enum(DOCUMENTSOORTEN),
  herkomst: z.enum(HERKOMSTEN),
  /** Op het scherm "Omschrijving van het document" (plan-werkplek-documenten.md, [P]). */
  onderwerp: z.string(),
  mediatype: z.enum(MEDIATYPES),
  /** In bytes. */
  grootte: z.number().int().nonnegative(),
  /** ISO-tijdstip. */
  toegevoegdOp: z.string(),
  zichtbaarVoorDeInwoner: z.enum(['ja', 'nee']),
});

export const documentenSchema = z.array(documentSchema);

export type Document = z.infer<typeof documentSchema>;
export type Documentsoort = Document['soort'];
export type Herkomst = Document['herkomst'];

const pad = (melding: string) => `/api/meldingen/${encodeURIComponent(melding)}/documenten`;

/** Het adres van de inhoud: de API geeft hem altijd als bijlage, met `nosniff`, `CSP: sandbox` en `no-store`. */
export const documentAdres = (melding: string, document: string): string =>
  `${pad(melding)}/${encodeURIComponent(document)}`;

/** De documenten bij een melding; undefined als de melding niet bestaat of niet aan jou is toegewezen (404). */
export async function haalDocumenten(melding: string): Promise<Document[] | undefined> {
  const antwoord = await fetch(pad(melding));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, documentenSchema);
}

/** Wat de API zegt bij een weigering met 422: welke eis niet gehaald is (`Ongeldige invoer: <fout>`). */
const weigeringSchema = z.object({ message: z.string() });

/** Een 503 omdat de melding even bezet is (ADR-0033, aanvulling 2026-11-14): na hoeveel seconden opnieuw. */
function opnieuwNa(antwoord: Response): number | null {
  const waarde = Number.parseInt(antwoord.headers.get('retry-after') ?? '', 10);
  return Number.isFinite(waarde) && waarde >= 0 ? waarde : null;
}

export type Toevoeging =
  | { soort: 'toegevoegd'; document: Document }
  | { soort: 'niet gevonden' }
  /** De BFF of nginx weigert de body (413). */
  | { soort: 'te groot' }
  /** De API toetst soort, herkomst, omschrijving en inhoud (422); `fout` is wat zij noemt, zonder voorvoegsel. */
  | { soort: 'ongeldig'; fout: string }
  | { soort: 'bezet'; opnieuwNa: number | null };

export interface Documentinvoer {
  soort: string;
  herkomst: string;
  onderwerp: string;
  /** De inhoud van het bestand; alleen in het geheugen, tot hij verstuurd is. */
  inhoud: Uint8Array;
}

/** Een bestand als base64, in stukken: een groot bestand in één keer laat de stack overlopen. */
export function alsBase64(bytes: Uint8Array): string {
  let tekens = '';
  for (let i = 0; i < bytes.length; i += 0x8000) tekens += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(tekens);
}

/** Voegt een document toe (`POST`, met de grote body van DOC4). Een onverwacht antwoord gooit `BffFout`. */
export async function voegDocumentToe(melding: string, invoer: Documentinvoer): Promise<Toevoeging> {
  const antwoord = await fetch(pad(melding), {
    method: 'POST',
    headers: { ...CSRF, 'content-type': 'application/json' },
    body: JSON.stringify({
      soort: invoer.soort,
      herkomst: invoer.herkomst,
      onderwerp: invoer.onderwerp,
      inhoud: alsBase64(invoer.inhoud),
    }),
  });
  if (antwoord.status === 404) return { soort: 'niet gevonden' };
  if (antwoord.status === 413) return { soort: 'te groot' };
  if (antwoord.status === 503) return { soort: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  if (antwoord.status === 422) {
    const lichaam = weigeringSchema.safeParse(await antwoord.json().catch(() => null));
    return { soort: 'ongeldig', fout: lichaam.success ? lichaam.data.message.replace(/^Ongeldige invoer: /, '') : '' };
  }
  if (antwoord.status !== 201) throw new BffFout(antwoord.status);
  return { soort: 'toegevoegd', document: await json(antwoord, documentSchema) };
}

export type Vrijgave =
  | { soort: 'vrijgegeven'; document: Document }
  | { soort: 'al vrijgegeven' }
  | { soort: 'niet gevonden' }
  | { soort: 'bezet'; opnieuwNa: number | null };

/** Geeft een document vrij aan de inwoner (R-018); kan niet terug. Een onverwacht antwoord gooit `BffFout`. */
export async function geefDocumentVrij(melding: string, document: string): Promise<Vrijgave> {
  const antwoord = await fetch(`${documentAdres(melding, document)}/vrijgeven`, { method: 'POST', headers: CSRF });
  if (antwoord.status === 409) return { soort: 'al vrijgegeven' };
  if (antwoord.status === 404) return { soort: 'niet gevonden' };
  if (antwoord.status === 503) return { soort: 'bezet', opnieuwNa: opnieuwNa(antwoord) };
  return { soort: 'vrijgegeven', document: await json(antwoord, documentSchema) };
}
