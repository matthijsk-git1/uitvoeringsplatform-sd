import { z } from 'zod';

// Instellingen van het nagebootste financiële systeem (ADR-0049, optie 5A). Het luistert standaard alleen op de eigen machine.

const schema = z.object({
  DB_HOST: z.string().trim().min(1),
  DB_PORT: z.coerce.number().int().min(1).max(65_535),
  FINANCIEEL_NAGEBOOTST_PASSWORD: z.string().min(1),
  FINANCIEEL_NAGEBOOTST_HOST: z.string().trim().min(1).default('127.0.0.1'),
  FINANCIEEL_NAGEBOOTST_PORT: z.coerce.number().int().min(1).max(65_535).default(3004),
  FINANCIEEL_NAGEBOOTST_UITVOEREN_NA_SECONDEN: z.coerce.number().int().min(1).max(86_400).default(5),
});

export interface FinancieelInstellingen {
  readonly database: { readonly host: string; readonly poort: number; readonly wachtwoord: string };
  readonly host: string;
  readonly poort: number;
  readonly uitvoerenNaSeconden: number;
}

export function leesFinancieelInstellingen(
  omgeving: Readonly<Record<string, string | undefined>>,
): FinancieelInstellingen {
  const uitkomst = schema.safeParse(omgeving);
  if (!uitkomst.success) {
    // Alleen de namen van variabelen, nooit de waarden.
    const variabelen = [...new Set(uitkomst.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Ongeldige of ontbrekende configuratie: ${variabelen.join(', ')}`);
  }
  const w = uitkomst.data;
  return {
    database: { host: w.DB_HOST, poort: w.DB_PORT, wachtwoord: w.FINANCIEEL_NAGEBOOTST_PASSWORD },
    host: w.FINANCIEEL_NAGEBOOTST_HOST,
    poort: w.FINANCIEEL_NAGEBOOTST_PORT,
    uitvoerenNaSeconden: w.FINANCIEEL_NAGEBOOTST_UITVOEREN_NA_SECONDEN,
  };
}
