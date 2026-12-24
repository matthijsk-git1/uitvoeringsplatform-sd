import { readdirSync } from 'node:fs';
import type { Page } from 'playwright';
import type { BeheerTestgegevens } from '../../dsl/poorten.ts';
import { omgeving } from '../../drivers/context.ts';

// Wat elk scherm van de werkplek opgeeft voor de toegankelijkheidscheck (`../werkplek.ts`): met welke gebruiker
// het wordt bekeken, welke testgegevens het nodig heeft en de toestanden waarin axe het controleert, in volgorde.
// Elk scherm is een bestand `<nn>-<scherm>.ts` in deze map dat `scherm` exporteert; de check vindt ze zelf en
// loopt ze af op de volgorde van het nummer. Een nieuw scherm is dus alleen een nieuw bestand.

/** De vaste peildatum in het adres, zodat de termijnen op elke dag hetzelfde zijn. */
export const PEILDATUM = '2026-11-16';

export const url = (pad: string): string => new URL(pad, omgeving('WERKPLEK_URL')).href;

/** Met welke rollen een scherm wordt bekeken; `anoniem` is zonder sessie. */
export type Gebruiker =
  | 'anoniem'
  | 'consulent'
  | 'teamleider'
  | 'consulent en teamleider'
  | 'beheerder'
  | 'jeugdconsulent'
  | 'jeugdteamleider'
  | 'jeugdbesluitvormer';

interface Testgebruiker {
  naam: string;
  gemeente: string;
  /** Krijgt voor deze check ook de rol consulent; na de check gaat die er weer af (LES-0011). */
  ookConsulent?: boolean;
}

/**
 * Wie er achter elke gebruiker zit: synthetische testgebruikers uit de realms. Een teamleider die ook consulent
 * is, staat niet in de realms; Hanna krijgt de rol erbij, zodat Tara alleen teamleider blijft.
 */
export const TESTGEBRUIKERS = {
  consulent: { naam: 'Fatima', gemeente: 'Vlietdorp' },
  teamleider: { naam: 'Tara', gemeente: 'Vlietdorp' },
  'consulent en teamleider': { naam: 'Hanna', gemeente: 'Heuvelstad', ookConsulent: true },
  // De testbeheerder van Vlietdorp, met alleen de rol beheerder (R-023, ADR-0035).
  beheerder: { naam: 'Bram', gemeente: 'Vlietdorp' },
  // De medewerkers van Jeugd in Vlietdorp, elk met alleen de eigen rol (R-041 van jeugd, ADR-0042).
  jeugdconsulent: { naam: 'Jasmijn', gemeente: 'Vlietdorp' },
  jeugdteamleider: { naam: 'Joost', gemeente: 'Vlietdorp' },
  jeugdbesluitvormer: { naam: 'Jamila', gemeente: 'Vlietdorp' },
} as const satisfies Record<Exclude<Gebruiker, 'anoniem'>, Testgebruiker>;

export interface Toestand {
  /** Zoals hij in de uitvoer staat. */
  naam: string;
  /** Een andere gebruiker dan die van het scherm, alleen voor deze toestand. */
  wie?: Gebruiker;
  /** Brengt de pagina in deze toestand en wacht tot die er staat; mag voortbouwen op de toestand ervoor. */
  zet(pagina: Page): Promise<void>;
}

export interface Scherm {
  /** Met welke gebruiker de toestanden draaien. Per gebruiker is er één pagina voor alle schermen. */
  wie: Gebruiker;
  /** Zet de testgegevens van dit scherm klaar. Die van alle schermen draaien eerst, voordat de browser start. */
  testgegevens?(beheer: BeheerTestgegevens): Promise<void>;
  toestanden: readonly Toestand[];
}

/** De schermbestanden in deze map (`<nn>-<scherm>.ts`), op de volgorde van hun nummer. */
export async function alleSchermen(): Promise<Scherm[]> {
  const map = new URL('./', import.meta.url);
  const bestanden = readdirSync(map)
    .filter((bestand) => /^\d+-[^/]+\.ts$/.test(bestand))
    // Op nummer; bij hetzelfde nummer op naam, niet op de taal van de machine.
    .sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10) || (a < b ? -1 : a > b ? 1 : 0));
  const schermen: Scherm[] = [];
  for (const bestand of bestanden) {
    const module = (await import(new URL(bestand, map).href)) as { scherm?: Scherm };
    if (!module.scherm) throw new Error(`${bestand} exporteert geen scherm`);
    schermen.push(module.scherm);
  }
  return schermen;
}
