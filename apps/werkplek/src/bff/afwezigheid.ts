import { z } from 'zod';
import { json } from './basis';
import { type Handeling, stuurHandeling } from './handeling';
import { haal } from '../sessie';

// Afwezigheid van de consulenten in een eigen team (R-009, AUD-069; de routes onder `/api/teams/:team/afwezigheid`). De schema's volgen de
// vaste velden van de API (`AFWEZIGHEID_VELDEN` in apps/api/src/wmo-melding/application/afwezigheid-bijhouden.ts): geen reden. `strict`:
// komt er in de API een veld bij, dan faalt het scherm hardop, en niet stil.

export const afwezigheidSchema = z
  .object({
    id: z.string(),
    /** Het interne ID; de naam komt uit `GET /api/mijn-teams`. */
    medewerker: z.string(),
    van: z.string(),
    /** Null: de einddatum is nog niet bekend. */
    totEnMet: z.string().nullable(),
  })
  .strict();
export const afwezigInTeamSchema = z.object({ team: z.string(), afwezigheden: z.array(afwezigheidSchema) }).strict();
const verwijderdSchema = z.object({ id: z.string() }).strict();

export type Afwezigheid = z.infer<typeof afwezigheidSchema>;
export type AfwezigInTeam = z.infer<typeof afwezigInTeamSchema>;

export interface Afwezigheidinvoer {
  /** Het interne ID van de consulent, of leeg. */
  medewerker: string;
  /** JJJJ-MM-DD, of leeg. */
  van: string;
  /** JJJJ-MM-DD, of leeg als de einddatum nog niet bekend is. */
  totEnMet: string;
}

const pad = (team: string) => `/api/teams/${encodeURIComponent(team)}/afwezigheid`;

/** Wie nu afwezig is of dat nog wordt; een auditregel op het team. Undefined als je er geen teamleider (meer) van bent (404). */
export async function haalAfwezigheid(team: string): Promise<AfwezigInTeam | undefined> {
  const antwoord = await haal(pad(team));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, afwezigInTeamSchema);
}

/** De API toetst de invoer; het scherm stuurt mee wat er staat, ook als dat leeg is. */
export const legAfwezigheidVast = (team: string, invoer: Afwezigheidinvoer): Promise<Handeling<Afwezigheid>> =>
  stuurHandeling('POST', pad(team), { ...invoer, totEnMet: invoer.totEnMet || null }, afwezigheidSchema);

/** Een andere laatste dag; leeg is: nog niet bekend. */
export const zetEinddatum = (team: string, id: string, totEnMet: string): Promise<Handeling<Afwezigheid>> =>
  stuurHandeling(
    'POST',
    `${pad(team)}/${encodeURIComponent(id)}/einddatum`,
    { totEnMet: totEnMet || null },
    afwezigheidSchema,
  );

export const verwijderAfwezigheid = (team: string, id: string): Promise<Handeling<unknown>> =>
  stuurHandeling('POST', `${pad(team)}/${encodeURIComponent(id)}/verwijderen`, undefined, verwijderdSchema);
