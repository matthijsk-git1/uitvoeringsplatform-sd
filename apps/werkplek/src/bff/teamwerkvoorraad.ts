import { z } from 'zod';
import { zaakverwijzingSchema } from './zaakverwijzing';
import { metPeildatum } from '../adres';
import { json } from './basis';
import { wachtOpSchema, werkvoorraadregelSchema } from './werkvoorraad';
import { haal } from '../sessie';

// De teamwerkvoorraad van de teamleider (ADR-0020, T1): de niet-afgeronde meldingen van de teams waarvan je
// teamleider bent, toegewezen of niet, in de volgorde van de API (R-003).

/** `WAAROM_BIJ_TEAM` in apps/api/src/wmo-melding/domain/wijkteam.ts. */
export const WAAROM_BIJ_TEAM = ['wijk', 'geen team bij de wijk', 'wijk onbekend', 'ander team'] as const;
export type WaaromBijTeam = (typeof WAAROM_BIJ_TEAM)[number];

/**
 * Eén regel van de teamwerkvoorraad: de dertien vaste velden van de API (`TEAMWERKVOORRAAD_VELDEN` in
 * `teamwerkvoorraad-bekijken.ts`, T4). De regel van de werkvoorraad, plus op wie ze wacht, waarom ze bij dit team ligt, het team en het interne ID van de
 * toegewezen consulent, of `null` als de melding aan niemand is toegewezen.
 */
export const teamwerkvoorraadregelSchema = werkvoorraadregelSchema.extend({
  wachtOp: wachtOpSchema,
  team: z.string(),
  toegewezenAan: z.string().nullable(),
  /** Of de melding door de wijk bij dit team ligt (R-082); null als de wijk geen rol speelde. De wijk zelf staat er niet bij. */
  waaromBijTeam: z.enum(WAAROM_BIJ_TEAM).nullable(),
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
