import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Bronantwoord } from './bevoegdheid.js';

// R-040 De andere ouder met gezag (docs/context/jeugd/regels.md).
// - B-057, BW art. 1:253i lid 1 [F]: bij gezamenlijk gezag mag één ouder alleen vertegenwoordigen, mits niet van bezwaren van
//   de andere ouder is gebleken. [A] Dat geldt ook voor een aanvraag bij de gemeente.
// - Geen toekenning zonder vastgelegde uitkomst, en geen antwoord is geen instemming: eigen productregel [P] (JB5).

export const ANDERE_OUDER_UITKOMSTEN = ['geen bezwaar gebleken', 'bezwaar', 'niet bereikt'] as const;

export type AndereOuderUitkomst = (typeof ANDERE_OUDER_UITKOMSTEN)[number];

/** Hoe de consulent contact had of zocht [P]. */
export const CONTACTMANIEREN = ['telefoon', 'gesprek', 'brief', 'e-mail'] as const;

export type Contactmanier = (typeof CONTACTMANIEREN)[number];

export interface UitkomstOverDeAndereOuder {
  readonly uitkomst: AndereOuderUitkomst;
  readonly dag: Kalenderdatum;
  readonly manier: Contactmanier;
}

/** De invoerfouten, als vaste waarden (422 met `reden`). */
export type AndereOuderFout =
  | 'uitkomst ontbreekt'
  | 'onbekende uitkomst'
  | 'dag ontbreekt'
  | 'dag ongeldig'
  | 'dag in de toekomst'
  | 'dag voor de aanvraag'
  | 'manier ontbreekt'
  | 'onbekende manier';

export type AndereOuderToets =
  | { readonly geldig: true; readonly uitkomst: UitkomstOverDeAndereOuder }
  | { readonly geldig: false; readonly fout: AndereOuderFout };

function leesDag(dag: string): Kalenderdatum | undefined {
  try {
    return kalenderdatum(dag);
  } catch {
    return undefined;
  }
}

/** [P] Contact van vóór de aanvraag ging niet over deze aanvraag, en contact in de toekomst bestaat niet. */
export function toetsAndereOuder(
  invoer: { readonly uitkomst: string; readonly dag: string; readonly manier: string },
  ontvangen: Kalenderdatum,
  vandaag: Kalenderdatum,
): AndereOuderToets {
  const fout = (f: AndereOuderFout): AndereOuderToets => ({ geldig: false, fout: f });
  if (invoer.uitkomst === '') return fout('uitkomst ontbreekt');
  const uitkomst = ANDERE_OUDER_UITKOMSTEN.find((u) => u === invoer.uitkomst);
  if (uitkomst === undefined) return fout('onbekende uitkomst');
  if (invoer.dag === '') return fout('dag ontbreekt');
  const dag = leesDag(invoer.dag);
  if (dag === undefined) return fout('dag ongeldig');
  if (dag > vandaag) return fout('dag in de toekomst');
  if (dag < ontvangen) return fout('dag voor de aanvraag');
  if (invoer.manier === '') return fout('manier ontbreekt');
  const manier = CONTACTMANIEREN.find((m) => m === invoer.manier);
  if (manier === undefined) return fout('onbekende manier');
  return { geldig: true, uitkomst: { uitkomst, dag, manier } };
}

/** Is er voor het besluit een uitkomst over de andere ouder nodig? Alleen bij gezamenlijk ouderlijk gezag. */
export const andereOuderNodig = (antwoord: Bronantwoord): boolean => antwoord === 'gezamenlijk ouderlijk gezag';

export type RedenAndereOuder =
  'andere ouder niet vastgelegd' | 'andere ouder niet bereikt' | 'bezwaar van de andere ouder';

/** Waarom er niet kan worden vastgesteld, of null. Alleen de laatste uitkomst telt (V-J10). */
export function houdtHetBesluitTegen(
  nodig: boolean,
  laatste: AndereOuderUitkomst | undefined,
): RedenAndereOuder | null {
  if (!nodig || laatste === 'geen bezwaar gebleken') return null;
  if (laatste === undefined) return 'andere ouder niet vastgelegd';
  return laatste === 'bezwaar' ? 'bezwaar van de andere ouder' : 'andere ouder niet bereikt';
}
