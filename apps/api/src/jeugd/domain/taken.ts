import type { AndereOuderUitkomst } from './andere-ouder.js';
import { type Bevoegdheidsuitkomst, type Bronantwoord, LEEFTIJDSGRENS } from './bevoegdheid.js';

// R-039, R-040 en R-043 De taken van de jeugdconsulent (docs/context/jeugd/regels.md). Een taak volgt uit wat er is
// vastgelegd en staat nergens opgeslagen (ADR-0029): hoogstens één per soort, ze horen vanzelf bij wie de zaak nu heeft
// (V-J11), en ze verdwijnen zodra er is gedaan wat nodig was. Twee taken vragen een oordeel dat het systeem niet kan zien;
// die sluit de consulent zelf af, en alleen dat afsluiten is een rij.

/** Wat de consulent zelf afsluit. */
export const AF_TE_SLUITEN_TAKEN = ['bevoegdheid veranderd', 'bekendmaking aan de andere ouder'] as const;
export type AfTeSluitenTaak = (typeof AF_TE_SLUITEN_TAKEN)[number];

export type Jeugdtaak = 'andere ouder' | 'kind twaalf geworden' | AfTeSluitenTaak;

/** De handelingen van de gemeente waarbij het gezag opnieuw wordt getoetst (R-039). */
export const GETOETSTE_GEMEENTEHANDELINGEN = ['vaststellen', 'mailen'] as const;
export type GetoetsteGemeentehandeling = (typeof GETOETSTE_GEMEENTEHANDELINGEN)[number];

/** De uitkomst van één toets bij een handeling van de gemeente. */
export interface ToetsBijHandeling {
  readonly handeling: GetoetsteGemeentehandeling;
  readonly antwoord: Bronantwoord;
  readonly uitkomst: Bevoegdheidsuitkomst;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

export function openTaken(zaak: {
  /** Heeft volgens het laatste antwoord van de bron ook een andere ouder het gezag? */
  readonly andereOuderNodig: boolean;
  readonly laatsteUitkomst: AndereOuderUitkomst | undefined;
  /** Null als de geboortedatum niet bekend is. */
  readonly leeftijd: number | null;
  /** In volgorde van tijd. */
  readonly toetsen: readonly ToetsBijHandeling[];
  readonly bekendgemaakt: boolean;
  /** Wat de consulent afsloot, met het ISO-tijdstip. */
  readonly afgesloten: readonly { readonly taak: AfTeSluitenTaak; readonly tijdstip: string }[];
}): Jeugdtaak[] {
  const taken: Jeugdtaak[] = [];
  const { andereOuderNodig, laatsteUitkomst, leeftijd, toetsen } = zaak;
  if (andereOuderNodig && (laatsteUitkomst === 'bezwaar' || laatsteUitkomst === 'niet bereikt')) {
    taken.push('andere ouder');
  }
  if (leeftijd !== null && leeftijd >= LEEFTIJDSGRENS) taken.push('kind twaalf geworden');
  // Wat na het afsluiten opnieuw gebeurt, is een nieuwe taak.
  const open = (taak: AfTeSluitenTaak, sinds: string) =>
    !zaak.afgesloten.some((a) => a.taak === taak && Date.parse(a.tijdstip) >= Date.parse(sinds));
  const laatste = toetsen.at(-1);
  if (laatste?.uitkomst === 'niet bevoegd' && open('bevoegdheid veranderd', laatste.tijdstip)) {
    taken.push('bevoegdheid veranderd');
  }
  const besluit = toetsen.filter((t) => t.handeling === 'vaststellen').at(-1);
  if (
    zaak.bekendgemaakt &&
    besluit?.antwoord === 'gezamenlijk ouderlijk gezag' &&
    open('bekendmaking aan de andere ouder', besluit.tijdstip)
  ) {
    taken.push('bekendmaking aan de andere ouder');
  }
  return taken;
}
