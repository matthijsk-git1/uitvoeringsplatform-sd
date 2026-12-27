import { z } from 'zod';
import { json } from './basis';
import { alsBase64, geefVrij, MEDIATYPES, type Toevoeging, voegToe, type Vrijgave } from './documentinhoud';
import { jeugdaanvraagPad, jeugdzaakkopSchema } from './jeugd';
import { haal } from '../sessie';

// De documenten bij een aanvraag voor jeugdhulp (R-042 van jeugd, ADR-0030): de lijst, toevoegen, ophalen als bijlage en
// vrijgeven aan de ouder. Versturen en vrijgeven gaan zoals bij de Wmo (`./documentinhoud.ts`). Een document heeft alleen een
// soort, geen omschrijving: die zou gegevens over het kind dragen.

/** De soorten die de API kent (`apps/api/src/jeugd/domain/document.ts`); de API toetst ze. */
export const JEUGDDOCUMENTSOORTEN = [
  'informatie van school',
  'verslag van een hulpverlener',
  'stuk van de ouder',
  'ander stuk',
] as const;

export const jeugddocumentSchema = z
  .object({
    id: z.string(),
    aanvraag: z.string(),
    soort: z.enum(JEUGDDOCUMENTSOORTEN),
    mediatype: z.enum(MEDIATYPES),
    /** In bytes. */
    grootte: z.number().int().nonnegative(),
    toegevoegdOp: z.string(),
    /** Null zolang de ouder het niet ziet. */
    vrijgegevenOp: z.string().nullable(),
  })
  .strict();
export const jeugddocumentenSchema = z
  .object({ zaaknummer: z.string(), zaakkop: jeugdzaakkopSchema, documenten: z.array(jeugddocumentSchema) })
  .strict();

export type Jeugddocument = z.infer<typeof jeugddocumentSchema>;
export type Jeugddocumenten = z.infer<typeof jeugddocumentenSchema>;

const pad = (aanvraag: string) => `${jeugdaanvraagPad(aanvraag)}/documenten`;

/** Het adres van de inhoud; de API geeft hem altijd als bijlage. */
export const jeugddocumentAdres = (aanvraag: string, document: string): string =>
  `${pad(aanvraag)}/${encodeURIComponent(document)}`;

/** De documenten; undefined als de aanvraag niet bestaat of niet aan jou is toegewezen (404). */
export async function haalJeugddocumenten(aanvraag: string): Promise<Jeugddocumenten | undefined> {
  const antwoord = await haal(pad(aanvraag));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, jeugddocumentenSchema);
}

export const voegJeugddocumentToe = (
  aanvraag: string,
  { soort, inhoud }: { soort: string; inhoud: Uint8Array },
): Promise<Toevoeging<Jeugddocument>> =>
  voegToe(pad(aanvraag), { soort, inhoud: alsBase64(inhoud) }, jeugddocumentSchema);

/** Geeft een document vrij aan de ouder die aanvroeg; kan niet terug. */
export const geefJeugddocumentVrij = (aanvraag: string, document: string): Promise<Vrijgave<Jeugddocument>> =>
  geefVrij(jeugddocumentAdres(aanvraag, document), jeugddocumentSchema);
