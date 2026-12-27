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

/** Hoe lang een statement hoogstens op een lock wacht, in ms (ADR-0033, aanvulling 2026-11-14). */
export const STANDAARD_LOCK_TIMEOUT_MS = 5000;

/**
 * Hoe lang een query van de API hoogstens duurt, in ms (ADR-0033, aanvulling 2026-12-25; AUD-049). [A] Een keuze, geen gemeten waarde.
 * Langer dan `lock_timeout` en dan de 10 seconden die de BFF wacht: de grens is er om de verbinding vrij te maken, niet om te haasten.
 */
export const STANDAARD_STATEMENT_TIMEOUT_MS = 30_000;

/** Een geheel getal groter dan 0, tot de grens van postgres (een int). 0 zou de grens uitzetten. */
export const timeoutMsSchema = z.number().int().min(1).max(2_147_483_647);

// Alleen cijfers: geen spatie, geen eenheid, geen 1e3.
const timeoutVariabele = z
  .string()
  .regex(/^[0-9]+$/)
  .transform(Number)
  .pipe(timeoutMsSchema)
  .optional();

const lockTimeoutSchema = z.object({ DB_LOCK_TIMEOUT_MS: timeoutVariabele });
const statementTimeoutSchema = z.object({ DB_STATEMENT_TIMEOUT_MS: timeoutVariabele });

/** `DB_LOCK_TIMEOUT_MS`, of de standaard van 5000 ms. Een ongeldige waarde wordt geweigerd. */
export function leesLockTimeout(omgeving: Omgeving): number {
  const uitkomst = lockTimeoutSchema.safeParse(omgeving);
  if (!uitkomst.success) throw fout(uitkomst.error);
  return uitkomst.data.DB_LOCK_TIMEOUT_MS ?? STANDAARD_LOCK_TIMEOUT_MS;
}

/** `DB_STATEMENT_TIMEOUT_MS`, of de standaard van 30.000 ms. Een ongeldige waarde wordt geweigerd. */
export function leesStatementTimeout(omgeving: Omgeving): number {
  const uitkomst = statementTimeoutSchema.safeParse(omgeving);
  if (!uitkomst.success) throw fout(uitkomst.error);
  return uitkomst.data.DB_STATEMENT_TIMEOUT_MS ?? STANDAARD_STATEMENT_TIMEOUT_MS;
}

function fout(fouten: z.ZodError): Error {
  // Alleen de namen van variabelen in de melding, nooit de waarden (geheimen).
  const variabelen = [...new Set(fouten.issues.map((issue) => String(issue.path[0])))];
  return new Error(`Ongeldige of ontbrekende configuratie: ${variabelen.join(', ')}`);
}

export function leesConfiguratie(omgeving: Omgeving): Configuratie {
  return leesVerbindingen(omgeving, 'app');
}

/**
 * De rol kennisgever_<gemeente> (ADR-0031): alleen voor de kennisgever, met minder grants dan de app-rol.
 * Leest KENNISGEVER_<NAAM>_PASSWORD.
 */
export function leesKennisgeverConfiguratie(omgeving: Omgeving): Configuratie {
  return leesVerbindingen(omgeving, 'kennisgever');
}

/**
 * De rol teambeheer_<gemeente> (ADR-0035, migratie 0027): alleen voor de beheerroutes, die teams, lidmaatschappen en
 * medewerkers wijzigen; de app-rol mag die alleen lezen. Leest TEAMBEHEER_<NAAM>_PASSWORD.
 */
export function leesTeambeheerConfiguratie(omgeving: Omgeving): Configuratie {
  return leesVerbindingen(omgeving, 'teambeheer');
}

/**
 * De rol ketenverzender_<gemeente> (ADR-0038, optie 4A; migratie 0032): alleen voor de verzender, die de uitgaande
 * wachtrij leest en pogingen, retourberichten en auditregels toevoegt. Leest KETENVERZENDER_<NAAM>_PASSWORD.
 */
export function leesKetenverzenderConfiguratie(omgeving: Omgeving): Configuratie {
  return leesVerbindingen(omgeving, 'ketenverzender');
}

/**
 * De rol vernietiger_<gemeente> (ADR-0041, optie 3A; migraties 0038 en 0039): alleen voor het beheercommando dat
 * vernietigt, nooit voor de API. Leest VERNIETIGER_<NAAM>_PASSWORD.
 */
export function leesVernietigerConfiguratie(omgeving: Omgeving): Configuratie {
  return leesVerbindingen(omgeving, 'vernietiger');
}

/**
 * De rol inkomen_<gemeente> (ADR-0050, optie 1B; migratie 0086): voor de code van Inkomen, en voor niets anders. Ze ziet in de audit alleen
 * de regels van Inkomen. Leest INKOMEN_<NAAM>_PASSWORD.
 */
export function leesInkomenConfiguratie(omgeving: Omgeving): Configuratie {
  return leesVerbindingen(omgeving, 'inkomen');
}

/**
 * De rol betaler_<gemeente> (ADR-0049, ADR-0050; migratie 0103): alleen voor het betaalproces. Ze leest twee views en voegt pogingen, antwoorden en
 * auditregels toe. Leest BETALER_<NAAM>_PASSWORD.
 */
export function leesBetalerConfiguratie(omgeving: Omgeving): Configuratie {
  return leesVerbindingen(omgeving, 'betaler');
}

/**
 * De databaserollen van elke gemeente: `<rol>_<gemeente>` (ADR-0012, ADR-0050). Dezelfde lijst als
 * `infra/compose/init/rollen-per-gemeente.txt`; `databaserollen.test.ts` houdt ze gelijk.
 */
export const DATABASEROLLEN = [
  'app',
  'kennisgever',
  'teambeheer',
  'ketenverzender',
  'vernietiger',
  'inkomen',
  'betaler',
] as const;

export type Databaserol = (typeof DATABASEROLLEN)[number];

const wachtwoordvariabele = (rol: Databaserol, gemeente: string) =>
  `${rol.toUpperCase()}_${gemeente.toUpperCase()}_PASSWORD`;

/** Alle rollen van elke gemeente, met hun wachtwoord: alleen voor het commando dat ontbrekende rollen toevoegt (ADR-0050). */
export function leesAlleRollen(omgeving: Omgeving): readonly GemeenteVerbinding[] {
  return DATABASEROLLEN.flatMap((rol) => leesVerbindingen(omgeving, rol).gemeenten);
}

function leesVerbindingen(omgeving: Omgeving, rol: Databaserol): Configuratie {
  const basis = basisSchema.safeParse(omgeving);
  if (!basis.success) throw fout(basis.error);

  const namen = basis.data.GEMEENTEN;
  const variabele = (naam: string) => wachtwoordvariabele(rol, naam);
  const ontbrekend = namen.map(variabele).filter((v) => !omgeving[v]);
  if (ontbrekend.length > 0) {
    throw new Error(`Ongeldige of ontbrekende configuratie: ${ontbrekend.join(', ')}`);
  }

  return {
    host: basis.data.DB_HOST,
    poort: basis.data.DB_PORT,
    gemeenten: namen.map((naam) => ({
      gemeente: parseGemeente(naam, namen),
      database: `gemeente_${naam}`,
      gebruiker: `${rol}_${naam}`,
      wachtwoord: omgeving[variabele(naam)] as string,
    })),
  };
}

/** De server en de gemeenten van deze omgeving, zonder een wachtwoord: voor een commando met de beheerrol (R-050, AUD-050). */
export function leesServer(omgeving: Omgeving): {
  readonly host: string;
  readonly poort: number;
  readonly gemeenten: readonly GemeenteId[];
} {
  const basis = basisSchema.safeParse(omgeving);
  if (!basis.success) throw fout(basis.error);
  const namen = basis.data.GEMEENTEN;
  return { host: basis.data.DB_HOST, poort: basis.data.DB_PORT, gemeenten: namen.map((n) => parseGemeente(n, namen)) };
}

/** Alleen voor de migraties en de beheercommando's (ADR-0012); de API zelf gebruikt deze gegevens nooit. */
export function leesBeheerConfiguratie(omgeving: Omgeving): BeheerConfiguratie {
  const beheer = beheerSchema.safeParse(omgeving);
  if (!beheer.success) throw fout(beheer.error);
  return { gebruiker: beheer.data.POSTGRES_ADMIN_USER, wachtwoord: beheer.data.POSTGRES_ADMIN_PASSWORD };
}
