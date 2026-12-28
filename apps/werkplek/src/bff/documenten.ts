import { z } from 'zod';
import { bewaarcategorieSchema } from './melding';
import { json } from './basis';
import { metPeildatum } from '../adres';
import { cliëntSchema } from './client';
import { zaakkopSchema } from './werkvoorraad';
import {
  alsBase64,
  geefVrij,
  MEDIATYPES,
  type Toevoeging as ToevoegingVan,
  voegToe,
  type Vrijgave as VrijgaveVan,
} from './documentinhoud';
import { haal } from '../sessie';

// De documenten bij een melding (W5; R-018, ADR-0030): de lijst, toevoegen, ophalen als bijlage en vrijgeven aan
// de inwoner. De schema's volgen precies wat de API geeft (`DocumentVoorDeConsulent` in
// apps/api/src/wmo-melding/application/documenten-consulent.ts). De inhoud van een document komt nooit in de
// werkplek terug: toevoegen stuurt hem als base64 en ophalen is een gewone link; de browser slaat het bestand op
// (DOC5). Geen inhoud in browseropslag of in een log.

/** De soorten en herkomsten die de API kent (`apps/api/src/wmo-melding/domain/document.ts`); de API toetst ze. */
export const DOCUMENTSOORTEN = ['medisch advies', 'offerte', 'persoonlijk plan', 'overig'] as const;
export const HERKOMSTEN = ['inwoner', 'consulent', 'externe partij'] as const;

/** De grens van de API (R-018), hier alleen om vooraf te helpen; de API beslist. */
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
  /**
   * Wat het document van de zaak overneemt (R-034 van archief; B-052 par. 1.5): de categorie, de grondslag en de
   * vroegste dag van vernietigen. Null bij "geen categorie". Afwezig in het antwoord op toevoegen en vrijgeven.
   */
  bewaring: z
    .object({ categorie: bewaarcategorieSchema, grondslag: z.string(), vroegsteDagVanVernietigen: z.string() })
    .nullish(),
});

export const documentenSchema = z.object({
  zaaknummer: z.string(),
  cliënt: cliëntSchema,
  zaakkop: zaakkopSchema,
  documenten: z.array(documentSchema),
});

export type Document = z.infer<typeof documentSchema>;
export type Documenten = z.infer<typeof documentenSchema>;
export type Documentsoort = Document['soort'];
export type Herkomst = Document['herkomst'];

const pad = (melding: string) => `/api/meldingen/${encodeURIComponent(melding)}/documenten`;

/** Het adres van de inhoud: de API geeft hem altijd als bijlage, met `nosniff`, `CSP: sandbox` en `no-store`. */
export const documentAdres = (melding: string, document: string): string =>
  `${pad(melding)}/${encodeURIComponent(document)}`;

/** De documenten bij een melding; undefined als de melding niet bestaat of niet aan jou is toegewezen (404). */
export async function haalDocumenten(melding: string, peildatum?: string): Promise<Documenten | undefined> {
  const antwoord = await haal(metPeildatum(pad(melding), peildatum));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, documentenSchema);
}

export type Toevoeging = ToevoegingVan<Document>;
export type Vrijgave = VrijgaveVan<Document>;

export interface Documentinvoer {
  soort: string;
  herkomst: string;
  onderwerp: string;
  /** De inhoud van het bestand; alleen in het geheugen, tot hij verstuurd is. */
  inhoud: Uint8Array;
  /** Bij elke poging dezelfde (ADR-0046). */
  inzending: string;
}

/** Voegt een document toe (`POST`, met de grote body van DOC4). */
export const voegDocumentToe = (melding: string, invoer: Documentinvoer): Promise<Toevoeging> =>
  voegToe(
    pad(melding),
    {
      soort: invoer.soort,
      herkomst: invoer.herkomst,
      onderwerp: invoer.onderwerp,
      inhoud: alsBase64(invoer.inhoud),
      inzending: invoer.inzending,
    },
    documentSchema,
  );

/** Geeft een document vrij aan de inwoner (R-018); kan niet terug. */
export const geefDocumentVrij = (melding: string, document: string): Promise<Vrijgave> =>
  geefVrij(documentAdres(melding, document), documentSchema);
