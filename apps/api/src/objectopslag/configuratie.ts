import { z } from 'zod';
import type { GemeenteId } from '../gemeente/gemeente.js';

// Configuratie van de objectopslag (ADR-0030), zoals die van de databases (ADR-0003, ADR-0012): per
// gemeente een eigen bucket en een eigen sleutel `app_<gemeente>`, en apart de sleutel `beheer`, die
// alleen de migratie gebruikt. Geheimen alleen uit de omgeving; een fout noemt de variabelen, nooit de
// waarden.

export interface ObjectopslagToegang {
  readonly gemeente: GemeenteId;
  readonly bucket: string;
  readonly sleutel: string;
  readonly geheim: string;
}

export interface ObjectopslagConfiguratie {
  readonly url: string;
  readonly gemeenten: readonly ObjectopslagToegang[];
}

/** Alleen voor de migratie: buckets aanmaken met Object Lock. De API gebruikt deze sleutel nooit. */
export interface ObjectopslagBeheer {
  readonly url: string;
  readonly sleutel: 'beheer';
  readonly geheim: string;
}

/** Alleen voor het herstel: het vernietigingsregister lezen (ADR-0041, aanvulling 2026-12-24). Schrijven kan deze sleutel niet. */
export interface ObjectopslagRegister {
  readonly url: string;
  readonly sleutel: 'register';
  readonly geheim: string;
}

type Omgeving = Readonly<Record<string, string | undefined>>;

const urlSchema = z.object({ OBJECTOPSLAG_URL: z.url({ protocol: /^https?$/ }) });
const geheimSchema = z.string().regex(/^[A-Za-z0-9]+$/);

/** Een bucketnaam kent geen underscore; de naam van een gemeente wel. */
export function bucketVan(gemeente: GemeenteId): string {
  return `gemeente-${gemeente.replaceAll('_', '-')}`;
}

/**
 * De bucket met de documenten van Inkomen (ADR-0050, optie 3A), met een eigen sleutel. Heet er ook een gemeente zo dat haar gewone bucket deze naam
 * krijgt, dan zou haar sleutel deze documenten openen; `leesInkomensopslagConfiguratie` weigert dat.
 */
export function inkomensbucketVan(gemeente: GemeenteId): string {
  return `${bucketVan(gemeente)}-inkomen`;
}

/** De bucket van het vernietigingsregister; geen enkele app-sleutel komt erbij. */
export function registerbucketVan(gemeente: GemeenteId): string {
  return `register-${gemeente.replaceAll('_', '-')}`;
}

type Sleutelsoort = 'app' | 'inkomen';

const geheimVariabele = (soort: Sleutelsoort, gemeente: GemeenteId) =>
  `OBJECTOPSLAG_${soort.toUpperCase()}_${gemeente.toUpperCase()}_PASSWORD`;

function ontbrekend(variabelen: readonly string[]): Error {
  return new Error(`Ongeldige of ontbrekende configuratie: ${variabelen.join(', ')}`);
}

function leesUrl(omgeving: Omgeving): string {
  const uitkomst = urlSchema.safeParse(omgeving);
  if (!uitkomst.success) throw ontbrekend(['OBJECTOPSLAG_URL']);
  return uitkomst.data.OBJECTOPSLAG_URL;
}

function leesToegang(
  omgeving: Omgeving,
  gemeenten: readonly GemeenteId[],
  soort: Sleutelsoort,
  bucket: (gemeente: GemeenteId) => string,
): ObjectopslagConfiguratie {
  const url = leesUrl(omgeving);
  const variabele = (gemeente: GemeenteId) => geheimVariabele(soort, gemeente);
  const fout = gemeenten.map(variabele).filter((v) => !geheimSchema.safeParse(omgeving[v]).success);
  if (fout.length > 0) throw ontbrekend(fout);
  return {
    url,
    gemeenten: gemeenten.map((gemeente) => ({
      gemeente,
      bucket: bucket(gemeente),
      sleutel: `${soort}_${gemeente}`,
      geheim: omgeving[variabele(gemeente)] as string,
    })),
  };
}

/** De toegang per gemeente; de gemeenten komen uit de databaseconfiguratie (GEMEENTEN). */
export function leesObjectopslagConfiguratie(
  omgeving: Omgeving,
  gemeenten: readonly GemeenteId[],
): ObjectopslagConfiguratie {
  return leesToegang(omgeving, gemeenten, 'app', bucketVan);
}

/** Idem voor de documenten van Inkomen: de sleutel `inkomen_<gemeente>` op de eigen bucket (ADR-0050, optie 3A). */
export function leesInkomensopslagConfiguratie(
  omgeving: Omgeving,
  gemeenten: readonly GemeenteId[],
): ObjectopslagConfiguratie {
  const gewoon = new Set(gemeenten.map(bucketVan));
  const dubbel = gemeenten.find((gemeente) => gewoon.has(inkomensbucketVan(gemeente)));
  if (dubbel !== undefined) throw new Error(`De bucket van Inkomen van ${dubbel} is ook die van een andere gemeente`);
  return leesToegang(omgeving, gemeenten, 'inkomen', inkomensbucketVan);
}

function leesGeheim(omgeving: Omgeving, variabele: string): string {
  const geheim = geheimSchema.safeParse(omgeving[variabele]);
  if (!geheim.success) throw ontbrekend([variabele]);
  return geheim.data;
}

export function leesObjectopslagBeheer(omgeving: Omgeving): ObjectopslagBeheer {
  return { url: leesUrl(omgeving), sleutel: 'beheer', geheim: leesGeheim(omgeving, 'OBJECTOPSLAG_BEHEER_PASSWORD') };
}

export function leesObjectopslagRegister(omgeving: Omgeving): ObjectopslagRegister {
  return {
    url: leesUrl(omgeving),
    sleutel: 'register',
    geheim: leesGeheim(omgeving, 'OBJECTOPSLAG_REGISTER_PASSWORD'),
  };
}
