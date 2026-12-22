import { z } from 'zod';
import { OPNIEUW_NA_TRANSPORTFOUT_SECONDEN } from '../berichtenverkeer/domain/verzending.js';

// Instellingen van de ketenverzender (ADR-0038, optie 4A), naast de databaseverbindingen met de eigen rol
// (leesKetenverzenderConfiguratie). Geen geheimen en geen adres van een keten: die is nagebootst (optie 5A).

export interface KetenverzenderInstellingen {
  readonly intervalSeconden: number;
  /** Na een transportfout pas na zoveel seconden opnieuw (R-033). */
  readonly opnieuwNaSeconden: number;
  /** Zonder pad geen hartslag: lokaal (`pnpm lokaal`, de omgevingstest) is er geen probe. */
  readonly hartslag: string | undefined;
}

type Omgeving = Readonly<Record<string, string | undefined>>;

const schema = z.object({
  KETENVERZENDER_INTERVAL_SECONDEN: z.coerce.number().int().min(1).max(3600).default(60),
  KETENVERZENDER_OPNIEUW_NA_SECONDEN: z.coerce
    .number()
    .int()
    .min(1)
    .max(86_400)
    .default(OPNIEUW_NA_TRANSPORTFOUT_SECONDEN),
  KETENVERZENDER_HARTSLAG: z.string().trim().min(1).optional(),
});

export function leesKetenverzenderInstellingen(omgeving: Omgeving): KetenverzenderInstellingen {
  const uitkomst = schema.safeParse(omgeving);
  if (!uitkomst.success) {
    // Alleen de namen van variabelen, nooit de waarden.
    const variabelen = [...new Set(uitkomst.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Ongeldige of ontbrekende configuratie: ${variabelen.join(', ')}`);
  }
  const w = uitkomst.data;
  return {
    intervalSeconden: w.KETENVERZENDER_INTERVAL_SECONDEN,
    opnieuwNaSeconden: w.KETENVERZENDER_OPNIEUW_NA_SECONDEN,
    hartslag: w.KETENVERZENDER_HARTSLAG,
  };
}
