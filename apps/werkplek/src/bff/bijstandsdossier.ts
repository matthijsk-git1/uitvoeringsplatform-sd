import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { type Handeling, stuurHandeling } from './handeling';
import { bijstandsaanvraagPad, bijstandszaakkopSchema } from './inkomen';

// Het dossier van een aanvraag voor bijzondere bijstand (R-071 van inkomen, ADR-0047): sluiten, bewaren, en een gesloten dossier terugvinden op zaaknummer.
// De schema's volgen `DOSSIER_VELDEN` en `GeslotenDossier` in dossier-sluiten.ts.

// De vaste waarden zijn die van de API; `inkomen.test.ts` legt ze ernaast (ADR-0028).
export const DOSSIERPUNTEN = [
  'besluit niet bekendgemaakt',
  'betaling niet uitgevoerd',
  'mail niet verstuurd',
  'open taak',
] as const;

export const bijstandsdossierSchema = z
  .object({
    zaakkop: bijstandszaakkopSchema,
    aanvraag: z.string(),
    zaaknummer: z.string(),
    /** ISO-tijdstip, of null zolang het dossier open is. */
    geslotenOp: z.string().nullable(),
    /** Wat het sluiten nu tegenhoudt. */
    openstaand: z.array(z.enum(DOSSIERPUNTEN)),
    /** Vanaf wanneer sluiten een taak is; null zolang er iets openstaat of als het dicht is. */
    sluitenVanaf: z.string().nullable(),
    bezwaarTot: z.string().nullable(),
    /** Null zolang het dossier open is. */
    bewaring: z.union([
      z
        .object({
          categorie: z.object({ nummer: z.string(), omschrijving: z.string() }).strict(),
          grondslag: z.string(),
          termijn: z.union([z.object({ jaren: z.number() }).strict(), z.object({ weken: z.number() }).strict()]),
          vroegsteDagVanVernietigen: z.string(),
          houdtTegen: z.literal('vordering').nullable(),
        })
        .strict(),
      z.literal('geen categorie'),
      z.null(),
    ]),
  })
  .strict();
export type Bijstandsdossier = z.infer<typeof bijstandsdossierSchema>;

export const geslotenDossierSchema = z
  .object({
    id: z.string(),
    zaaknummer: z.string(),
    geslotenOp: z.string(),
    team: z.string(),
    /** Intern ID; komt nooit in beeld. */
    consulent: z.string().nullable(),
  })
  .strict();
export type GeslotenDossier = z.infer<typeof geslotenDossierSchema>;

/** Undefined als de aanvraag niet bestaat of niet aan jou is toegewezen (404). */
export async function haalBijstandsdossier(aanvraag: string): Promise<Bijstandsdossier | undefined> {
  const antwoord = await haal(`${bijstandsaanvraagPad(aanvraag)}/dossier`);
  return antwoord.status === 404 ? undefined : json(antwoord, bijstandsdossierSchema);
}

export const sluitBijstandsdossier = (aanvraag: string): Promise<Handeling<Bijstandsdossier>> =>
  stuurHandeling('POST', `${bijstandsaanvraagPad(aanvraag)}/sluiting`, undefined, bijstandsdossierSchema);

/** Undefined als er voor jou geen gesloten dossier met dit nummer is (404), of als het geen nummer kan zijn (400). */
export async function zoekGeslotenDossier(zaaknummer: string): Promise<GeslotenDossier | undefined> {
  const antwoord = await haal(`/api/inkomen/gesloten-dossiers/${encodeURIComponent(zaaknummer)}`);
  return antwoord.status === 404 || antwoord.status === 400 ? undefined : json(antwoord, geslotenDossierSchema);
}
