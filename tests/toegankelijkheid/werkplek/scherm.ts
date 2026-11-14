import type { Page } from 'playwright';
import type { BeheerTestgegevens } from '../../dsl/poorten.ts';
import { omgeving } from '../../drivers/context.ts';

// Wat elk scherm van de werkplek opgeeft voor de toegankelijkheidscheck (`../werkplek.ts`): wie het bekijkt,
// welke testgegevens het nodig heeft en de toestanden waarin axe het controleert, in volgorde.

/** De vaste peildatum in het adres, zodat de termijnen op elke dag hetzelfde zijn. */
export const PEILDATUM = '2026-11-16';

export const url = (pad: string): string => new URL(pad, omgeving('WERKPLEK_URL')).href;

export interface Toestand {
  /** Zoals hij in de uitvoer staat. */
  naam: string;
  /** Brengt de pagina in deze toestand en wacht tot die er staat; mag voortbouwen op de toestand ervoor. */
  zet(pagina: Page): Promise<void>;
}

export interface Scherm {
  /** Zonder sessie, of ingelogd als de consulent Fatima. Elk van beide is één pagina voor alle schermen. */
  wie: 'anoniem' | 'consulent';
  /** Zet de testgegevens van dit scherm klaar. Die van alle schermen draaien eerst, voordat de browser start. */
  testgegevens?(beheer: BeheerTestgegevens): Promise<void>;
  toestanden: readonly Toestand[];
}
