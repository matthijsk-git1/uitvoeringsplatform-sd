import { z } from 'zod';
import { json } from './basis';
import { haal } from '../sessie';
import { verdeelsoortSchema } from './verdeelsoort';

// De eigen teams met hun consulenten (ADR-0034; `GET /api/mijn-teams`): de teams waarvan je teamleider bent, met per
// team de consulenten met hun interne ID en weergavenaam. Voor de keuzelijst bij herverdelen (R-010) en de naam in
// de kolom Toegewezen van de teamwerkvoorraad (beslispunt C). Het schema volgt precies de vaste velden van de API
// (`MIJN_TEAMS_VELDEN` in apps/api/src/wmo-melding/application/mijn-teams-bekijken.ts): geen teamleiders, geen
// afwezigheid, geen aantallen. `strict`: komt er in de API een veld bij, dan faalt het scherm hardop, en niet stil.

/** Een consulent in een eigen team: het interne ID (voor `naar`) en de weergavenaam, of null als die er niet is. */
export const collegaSchema = z.object({ id: z.string(), naam: z.string().nullable() }).strict();

/** Een team waar een zaak van dit team heen kan: alleen ID en naam (R-010, AUD-017). */
export const anderTeamSchema = z.object({ id: z.string(), naam: z.string() }).strict();

export const mijnTeamSchema = z
  .object({
    id: z.string(),
    naam: z.string(),
    /** Hoe het team vandaag nieuwe meldingen verdeelt; de beheerder kiest dat (R-076). */
    verdeling: verdeelsoortSchema,
    consulenten: z.array(collegaSchema),
    andereTeams: z.array(anderTeamSchema),
  })
  .strict();

export const mijnTeamsSchema = z.object({ teams: z.array(mijnTeamSchema) }).strict();

export type Collega = z.infer<typeof collegaSchema>;
export type MijnWmoTeam = z.infer<typeof mijnTeamSchema>;
export interface MijnWmoTeams {
  teams: MijnWmoTeam[];
}
/** Wat een eigen team in elk domein heeft; alleen een team van de Wmo verdeelt met een regel. */
export type MijnTeam = Omit<MijnWmoTeam, 'verdeling'>;
export interface MijnTeams {
  teams: MijnTeam[];
}

/** De eigen teams; een auditregel per team met het doel `werk verdelen` (ADR-0034). */
export async function haalMijnTeams(): Promise<MijnWmoTeams> {
  return json(await haal('/api/mijn-teams'), mijnTeamsSchema);
}
