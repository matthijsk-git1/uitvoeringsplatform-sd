import { z } from 'zod';
import { type GemeenteId, parseGemeente } from './gemeente.js';

/** Configuratie van de databaseverbindingen per gemeente (ADR-0003, ADR-0012). */
export interface Configuratie {
  readonly host: string;
  readonly poort: number;
  readonly gemeenten: readonly GemeenteVerbinding[];
}

export interface GemeenteVerbinding {
  readonly gemeente: GemeenteId;
  readonly database: string;
  readonly gebruiker: string;
  readonly wachtwoord: string;
}

export interface BeheerConfiguratie {
  readonly gebruiker: string;
  readonly wachtwoord: string;
}

type Omgeving = Readonly<Record<string, string | undefined>>;

// Gemeentenamen komen in database- en rolnamen; alleen kleine letters, cijfers en underscores.
const gemeentenaam = /^[a-z][a-z0-9_]*$/;

const basisSchema = z.object({
  DB_HOST: z.string().trim().min(1),
  DB_PORT: z.coerce.number().int().min(1).max(65_535),
  GEMEENTEN: z
    .string()
    .transform((waarde) =>
      waarde
        .split(',')
        .map((naam) => naam.trim())
        .filter((naam) => naam.length > 0),
    )
    .pipe(
      z
        .array(z.string().regex(gemeentenaam))
        .min(1)
        .refine((namen) => new Set(namen).size === namen.length, 'dubbele gemeente'),
    ),
});

const beheerSchema = z.object({
  POSTGRES_ADMIN_USER: z.string().min(1),
  POSTGRES_ADMIN_PASSWORD: z.string().min(1),
});

function fout(fouten: z.ZodError): Error {
  // Alleen de namen van variabelen in de melding, nooit de waarden (geheimen).
  const variabelen = [...new Set(fouten.issues.map((issue) => String(issue.path[0])))];
  return new Error(`Ongeldige of ontbrekende configuratie: ${variabelen.join(', ')}`);
}

export function leesConfiguratie(omgeving: Omgeving): Configuratie {
  const basis = basisSchema.safeParse(omgeving);
  if (!basis.success) throw fout(basis.error);

  const namen = basis.data.GEMEENTEN;
  const ontbrekend = namen.map(wachtwoordVariabele).filter((variabele) => !omgeving[variabele]);
  if (ontbrekend.length > 0) {
    throw new Error(`Ongeldige of ontbrekende configuratie: ${ontbrekend.join(', ')}`);
  }

  return {
    host: basis.data.DB_HOST,
    poort: basis.data.DB_PORT,
    gemeenten: namen.map((naam) => ({
      gemeente: parseGemeente(naam, namen),
      database: `gemeente_${naam}`,
      gebruiker: `app_${naam}`,
      wachtwoord: omgeving[wachtwoordVariabele(naam)] as string,
    })),
  };
}

/** Alleen voor migraties (ADR-0012); de API zelf gebruikt deze gegevens nooit. */
export function leesBeheerConfiguratie(omgeving: Omgeving): BeheerConfiguratie {
  const beheer = beheerSchema.safeParse(omgeving);
  if (!beheer.success) throw fout(beheer.error);
  return { gebruiker: beheer.data.POSTGRES_ADMIN_USER, wachtwoord: beheer.data.POSTGRES_ADMIN_PASSWORD };
}

function wachtwoordVariabele(naam: string): string {
  return `APP_${naam.toUpperCase()}_PASSWORD`;
}
