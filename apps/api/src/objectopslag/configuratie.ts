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

/** De bucket van het vernietigingsregister; geen enkele app-sleutel komt erbij. */
export function registerbucketVan(gemeente: GemeenteId): string {
  return `register-${gemeente.replaceAll('_', '-')}`;
}

const geheimVariabele = (gemeente: GemeenteId) => `OBJECTOPSLAG_APP_${gemeente.toUpperCase()}_PASSWORD`;

function ontbrekend(variabelen: readonly string[]): Error {
  return new Error(`Ongeldige of ontbrekende configuratie: ${variabelen.join(', ')}`);
}

function leesUrl(omgeving: Omgeving): string {
  const uitkomst = urlSchema.safeParse(omgeving);
  if (!uitkomst.success) throw ontbrekend(['OBJECTOPSLAG_URL']);
  return uitkomst.data.OBJECTOPSLAG_URL;
}

/** De toegang per gemeente; de gemeenten komen uit de databaseconfiguratie (GEMEENTEN). */
export function leesObjectopslagConfiguratie(
  omgeving: Omgeving,
  gemeenten: readonly GemeenteId[],
): ObjectopslagConfiguratie {
  const url = leesUrl(omgeving);
  const fout = gemeenten.map(geheimVariabele).filter((v) => !geheimSchema.safeParse(omgeving[v]).success);
  if (fout.length > 0) throw ontbrekend(fout);
  return {
    url,
    gemeenten: gemeenten.map((gemeente) => ({
      gemeente,
      bucket: bucketVan(gemeente),
      sleutel: `app_${gemeente}`,
      geheim: omgeving[geheimVariabele(gemeente)] as string,
    })),
  };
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
