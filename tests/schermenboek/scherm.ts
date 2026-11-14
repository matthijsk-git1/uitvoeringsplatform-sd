import type { Locator, Page } from 'playwright';

// Wat elk scherm opgeeft voor het schermenboek (`./schermenboek.ts`). Elk scherm is een bestand
// `<app>/<nn>-<scherm>.ts` dat `scherm` exporteert; het commando vindt ze zelf en loopt ze af op de volgorde van
// het nummer. De naam van het scherm in de afbeeldingen is het deel na het nummer. Een nieuw scherm is dus alleen
// een nieuw bestand. De BFF is nagebootst: geen database, geen Keycloak, geen Docker.

/** De vaste peildatum in het adres van de werkplek, dezelfde als in de voorbeelden: de termijnen staan vast. */
export const PEILDATUM = '2026-11-16';

/** Wie er is ingelogd, zoals `GET /auth/ik` het geeft; `anoniem` is zonder sessie (401). */
export type Wie = { gemeente: string; rollen: string[] } | 'anoniem';

/** Een antwoord van de nagebootste BFF. Zonder lichaam een leeg antwoord. */
export interface Antwoord {
  status: number;
  lichaam?: unknown;
  /** Headers erbij, zoals `Retry-After` bij 503. */
  headers?: Record<string, string>;
}

/**
 * Per "METHODE /pad" (zonder zoekdeel) een antwoord, of een functie die het antwoord kiest op de verzoeken die
 * eerder in deze toestand kwamen (bijvoorbeeld: na het oppakken staat de melding in behandeling). Een verzoek naar
 * `/auth` of `/api` zonder antwoord laat het commando falen: elk antwoord staat in de toestand.
 */
export type NagebootsteBff = Record<string, Antwoord | ((eerder: readonly string[]) => Antwoord)>;

export interface Toestand {
  /** In de bestandsnaam: kleine letters, cijfers en streepjes. */
  naam: string;
  /** Wat je ziet; komt in de README. */
  beschrijving: string;
  /** Het pad in de app, met de peildatum waar het scherm die leest. */
  adres: string;
  /** Een andere gebruiker dan die van het scherm, alleen voor deze toestand. */
  wie?: Wie;
  /** De antwoorden van de BFF, naast de standaard (`GET /auth/ik` voor `wie` en `GET /auth/gemeenten`). */
  bff?: NagebootsteBff;
  /** Wat de gebruiker doet om in de toestand te komen, na het openen van het adres. */
  handeling?(pagina: Page): Promise<void>;
  /** Iets dat er pas staat als de toestand compleet is; het commando wacht erop voor de afbeelding. */
  klaar(pagina: Page): Locator;
}

export interface Scherm {
  /** De kop in de README. */
  titel: string;
  /** Met welke gebruiker de toestanden draaien. */
  wie: Wie;
  toestanden: readonly Toestand[];
}

/** 200 met dit lichaam. */
export const ok = (lichaam: unknown): Antwoord => ({ status: 200, lichaam });

/** 404 zonder lichaam: niet gevonden of niet van jou. */
export const nietGevonden: Antwoord = { status: 404 };
