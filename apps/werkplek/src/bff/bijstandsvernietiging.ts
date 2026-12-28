import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { type Handeling, stuurHandeling } from './handeling';

// De vernietigingslijst van bijzondere bijstand (R-073 van inkomen, ADR-0041), voor de inkomensteamleider. Het schema volgt `DOSSIER_OP_DE_LIJST_VELDEN` in
// apps/api/src/inkomen/application/vernietigingslijst.ts: geen inwoner, consulent of bedrag.

// De vaste waarden zijn die van de API; `inkomen.test.ts` legt ze ernaast (ADR-0028).
export const VERNIETIGSTANDEN = ['wacht op controle', 'akkoord'] as const;

export const teVernietigenDossierSchema = z
  .object({
    /** Intern ID; komt nooit in beeld. */
    id: z.string(),
    zaaknummer: z.string(),
    categorie: z.object({ nummer: z.string(), omschrijving: z.string() }).strict(),
    grondslag: z.string(),
    geslotenOp: z.string(),
    vroegsteDagVanVernietigen: z.string(),
    stand: z.enum(VERNIETIGSTANDEN),
  })
  .strict();
export type TeVernietigenDossier = z.infer<typeof teVernietigenDossierSchema>;

export const dossiersTeVernietigenSchema = z.array(teVernietigenDossierSchema);

const PAD = '/api/inkomen/vernietigingslijst';
const uitzonderingSchema = z.object({ id: z.string(), uitgezonderdTotEnMet: z.string() }).strict();

/** Wat het langst aan de beurt is, staat eerst. De API schrijft een auditregel per dossier. */
export const haalDossiersTeVernietigen = async (): Promise<readonly TeVernietigenDossier[]> =>
  json(await haal(PAD), dossiersTeVernietigenSchema);

/** `geenBezwaar`: de teamleider heeft nagegaan dat er geen bezwaar of beroep loopt; het systeem weet dat niet. */
export const geefAkkoordOpDossier = (id: string, geenBezwaar: boolean): Promise<Handeling<TeVernietigenDossier>> =>
  stuurHandeling('POST', `${PAD}/${encodeURIComponent(id)}/akkoord`, { geenBezwaar }, teVernietigenDossierSchema);

export const zonderDossierUit = (
  id: string,
  uitzondering: { reden: string; einddatum: string },
): Promise<Handeling<z.infer<typeof uitzonderingSchema>>> =>
  stuurHandeling('POST', `${PAD}/${encodeURIComponent(id)}/uitzonderen`, uitzondering, uitzonderingSchema);
