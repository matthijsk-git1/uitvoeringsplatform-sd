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

/**
 * Zoekt in een werkvoorraad op zaaknummer. Na eerdere runs en scenario's kan de lijst langer zijn dan één pagina
 * (vijftien regels), en staat een zaak van deze run niet vanzelf in beeld (LES-0011).
 */
export const zoekZaak = (pagina: Page, nummer: string): Promise<void> =>
  pagina.getByRole('searchbox', { name: 'Zoek op zaaknummer' }).fill(nummer);

/** Met welke rollen een scherm wordt bekeken; `anoniem` is zonder sessie. */
export type Gebruiker =
  | 'anoniem'
  | 'consulent'
  | 'teamleider'
  | 'consulent en teamleider'
  | 'beheerder'
  | 'goedkeurder'
  | 'jeugdconsulent'
  | 'jeugdteamleider'
  | 'jeugdbesluitvormer'
  | 'inkomensconsulent'
  | 'inkomensteamleider'
  | 'inkomensbesluitvormer'
  | 'uitkeringsadministrateur';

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
  // Beoordeelt wat Bram voorstelt (R-079, ADR-0052).
  goedkeurder: { naam: 'Gijs', gemeente: 'Vlietdorp' },
  // De medewerkers van Jeugd in Vlietdorp, elk met alleen de eigen rol (R-041 van jeugd, ADR-0042).
  jeugdconsulent: { naam: 'Jasmijn', gemeente: 'Vlietdorp' },
  jeugdteamleider: { naam: 'Joost', gemeente: 'Vlietdorp' },
  jeugdbesluitvormer: { naam: 'Jamila', gemeente: 'Vlietdorp' },
  // De medewerkers van Inkomen in Vlietdorp, elk met alleen de eigen rol (R-072 van inkomen, ADR-0050).
  inkomensconsulent: { naam: 'Ivo', gemeente: 'Vlietdorp' },
  inkomensteamleider: { naam: 'Imke', gemeente: 'Vlietdorp' },
  inkomensbesluitvormer: { naam: 'Ines', gemeente: 'Vlietdorp' },
  uitkeringsadministrateur: { naam: 'Udo', gemeente: 'Vlietdorp' },
} as const satisfies Record<Exclude<Gebruiker, 'anoniem'>, Testgebruiker>;

/**
 * Wacht op de uitkomst van een handeling, en eist dat de gebruiker haar ziet (AUD-056): de focus staat op de melding en niet op
 * `body`, en de melding staat helemaal in het venster (1280 × 720). Axe ziet dit niet.
 */
export async function uitkomstInBeeld(pagina: Page, tekst: string | RegExp): Promise<void> {
  const melding = pagina.getByRole('status').filter({ hasText: tekst });
  await melding.waitFor();
  const gezien = async () => {
    const vak = await melding.boundingBox();
    const hoogte = pagina.viewportSize()?.height ?? 0;
    return {
      focus: (await pagina.locator(':focus').filter({ has: melding }).count()) === 1,
      inBeeld: vak !== null && vak.y >= 0 && vak.y + vak.height <= hoogte,
    };
  };
  // De focus komt een render na de melding.
  const tot = Date.now() + 2000;
  let stand = await gezien();
  while (!(stand.focus && stand.inBeeld) && Date.now() < tot) {
    await pagina.waitForTimeout(50);
    stand = await gezien();
  }
  if (!stand.focus) throw new Error(`De focus staat niet op de melding ${String(tekst)}`);
  if (!stand.inBeeld) throw new Error(`De melding ${String(tekst)} valt buiten beeld`);
}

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
