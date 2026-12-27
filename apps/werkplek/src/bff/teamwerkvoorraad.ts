import { z } from 'zod';
import { zaakverwijzingSchema } from './zaakverwijzing';
import { metPeildatum } from '../adres';
import { json } from './basis';
import { wachtOpSchema, werkvoorraadregelSchema } from './werkvoorraad';
import { haal } from '../sessie';

// De teamwerkvoorraad van de teamleider (ADR-0020, T1): de niet-afgeronde meldingen van de teams waarvan je
// teamleider bent, toegewezen of niet, in de volgorde van de API (R-003).

/**
 * Eén regel van de teamwerkvoorraad: de twaalf vaste velden van de API (`TEAMWERKVOORRAAD_VELDEN` in
 * `teamwerkvoorraad-bekijken.ts`, T4). De regel van de werkvoorraad, plus op wie ze wacht, het team en het interne ID van de
 * toegewezen consulent, of `null` als de melding aan niemand is toegewezen.
 */
export const teamwerkvoorraadregelSchema = werkvoorraadregelSchema.extend({
  wachtOp: wachtOpSchema,
  team: z.string(),
  toegewezenAan: z.string().nullable(),
});

export const teamwerkvoorraadSchema = z.object({
  peildatum: z.string(),
  meldingen: z.array(teamwerkvoorraadregelSchema),
  /** De meldingen waarbij de e-mail over een bericht na 48 uur nog niet weg is; alleen het ID en het zaaknummer, ook van een afgeronde
   * melding (R-021). */
  emailNietVerstuurd: z.array(zaakverwijzingSchema),
});

export type Teamwerkvoorraadregel = z.infer<typeof teamwerkvoorraadregelSchema>;
export type Teamwerkvoorraad = z.infer<typeof teamwerkvoorraadSchema>;

export async function haalTeamwerkvoorraad(peildatum?: string): Promise<Teamwerkvoorraad> {
  return json(await haal(metPeildatum('/api/teamwerkvoorraad', peildatum)), teamwerkvoorraadSchema);
}
