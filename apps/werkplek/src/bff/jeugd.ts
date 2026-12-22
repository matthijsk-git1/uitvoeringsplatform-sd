import { z } from 'zod';
import { CSRF, json } from './basis';
import { type Herverdeelinvoer, type Herverdeling, stuurToewijzing } from './herverdelen';
import { collegaSchema } from './mijn-teams';

// Jeugd in de werkplek (R-041 van jeugd, ADR-0042; de routes onder `/api/jeugd/`). De schema's volgen precies de vaste
// velden van de API (`JEUGDWERK_VELDEN` en `JEUGDZAAK_VELDEN` in apps/api/src/jeugd/application/jeugdzaken-behandelen.ts,
// `JEUGDTEAM_VELDEN` in jeugdwerk-verdelen.ts). `strict`: komt er in de API een veld bij, dan faalt het scherm hardop.
// De stand en de beslisdatum komen uit de API; de werkplek rekent niets uit.

/** De uiterste beslisdatum met uitleg (R-038 van jeugd); null als ze niet te berekenen is (ADR-0015). */
const beslissingSchema = z.object({ einddatum: z.string().nullable(), uitleg: z.string() }).strict();
const standSchema = z.enum(['nog niet toegewezen', 'toegewezen', 'in behandeling']);

const jeugdwerkregelSchema = z
  .object({
    id: z.string(),
    datumVanOntvangst: z.string(),
    voorziening: z.string(),
    beslissing: beslissingSchema,
    stand: standSchema,
  })
  .strict();
export const jeugdwerkvoorraadSchema = z.array(jeugdwerkregelSchema);

/** Eén aanvraag met de inhoud, voor de jeugdconsulent bij wie ze ligt. Nooit een BSN of geboortedatum. */
export const jeugdzaakSchema = jeugdwerkregelSchema
  .extend({
    hulpvraag: z.string(),
    kind: z.object({ naam: z.string(), leeftijd: z.number().nullable() }).strict(),
    aanvrager: z.object({ naam: z.string() }).strict(),
  })
  .strict();

const jeugdteamregelSchema = z
  .object({
    id: z.string(),
    datumVanOntvangst: z.string(),
    beslissing: beslissingSchema,
    stand: standSchema,
    consulent: z.string().nullable(),
  })
  .strict();

/** De eigen Jeugdteams met hun consulenten en aanvragen, zonder de inhoud. */
export const jeugdteamsSchema = z.array(
  z
    .object({
      id: z.string(),
      naam: z.string(),
      consulenten: z.array(collegaSchema),
      aanvragen: z.array(jeugdteamregelSchema),
    })
    .strict(),
);

export const jeugdToegewezenSchema = z.object({ id: z.string(), consulent: z.string() }).strict();

export type Jeugdwerkvoorraad = z.infer<typeof jeugdwerkvoorraadSchema>;
export type Jeugdzaak = z.infer<typeof jeugdzaakSchema>;
export type Jeugdteams = z.infer<typeof jeugdteamsSchema>;
export type Jeugdteam = Jeugdteams[number];
export type JeugdToegewezen = z.infer<typeof jeugdToegewezenSchema>;

const aanvraag = (id: string) => `/api/jeugd/aanvragen/${encodeURIComponent(id)}`;

/** De eigen aanvragen; een auditregel per aanvraag met het doel `jeugdhulp beoordelen`. */
export async function haalJeugdwerkvoorraad(): Promise<Jeugdwerkvoorraad> {
  return json(await fetch('/api/jeugd/werkvoorraad'), jeugdwerkvoorraadSchema);
}

/** Eén aanvraag; undefined als ze niet bestaat of niet aan jou is toegewezen (404). */
export async function haalJeugdzaak(id: string): Promise<Jeugdzaak | undefined> {
  const antwoord = await fetch(aanvraag(id));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, jeugdzaakSchema);
}

/** Pakt een aanvraag op en geeft de tekst voor de gebruiker. */
export async function pakJeugdaanvraagOp(id: string): Promise<string> {
  const status = await fetch(`${aanvraag(id)}/oppakken`, { method: 'POST', headers: CSRF }).then(
    (antwoord) => antwoord.status,
    () => 0,
  );
  if (status === 200) return `Aanvraag ${id} is opgepakt en staat nu in behandeling.`;
  if (status === 404) return `Aanvraag ${id} is niet (meer) aan jou toegewezen.`;
  return `Oppakken van aanvraag ${id} is niet gelukt. Probeer het opnieuw.`;
}

/** De eigen Jeugdteams; een auditregel per team en per aanvraag met het doel `jeugd werk verdelen`. */
export async function haalJeugdteams(): Promise<Jeugdteams> {
  return json(await fetch('/api/jeugd/teams'), jeugdteamsSchema);
}

/** Wijst een aanvraag toe, of herverdeelt haar met een reden. */
export const wijsJeugdaanvraagToe = (id: string, invoer: Herverdeelinvoer): Promise<Herverdeling> =>
  stuurToewijzing(`${aanvraag(id)}/toewijzen`, invoer, jeugdToegewezenSchema);
