import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-088 van wmo-aanvraag en R-093 van jeugd: wat bij elk domein gelijk is aan een afwijzing (docs/context/wmo-aanvraag/regels.md; ADR-0055, optie 1A).
// Welk artikel bij een grond hoort, wanneer een grond kan en de zin voor de inwoner staan bij het domein.
// - De vaste lijst met gronden, en dat het systeem geen uitkomst voorstelt: eigen productregel [P].
// - B-007, Awb art. 3:46 [F]: een besluit rust op een deugdelijke motivering; daarom bij `werkt niet mee` ook wat de gemeente vroeg, en wanneer.

/** `niet behandelen`: R-090 van wmo-aanvraag en R-094 van jeugd; zie `aanvulling.ts`. */
export const UITKOMSTEN = ['toekenning', 'afwijzing', 'niet behandelen'] as const;
export type Uitkomst = (typeof UITKOMSTEN)[number];

export const AFWIJZINGSGRONDEN = ['eigen mogelijkheden', 'andere wet', 'andere gemeente', 'werkt niet mee'] as const;
export type Afwijzingsgrond = (typeof AFWIJZINGSGRONDEN)[number];

/** Kort: het staat naast de motivering, en in de brief. Vrije tekst met persoonsgegevens: nooit loggen. */
export const GEVRAAGD_MAX = 2_000;
/** [P] Tegen een vergissing: zo vaak vraagt een gemeente niet. */
export const GEVRAAGD_OP_MAX = 20;

/** Wat de consulent bij een afwijzing vastlegt, naast de motivering. Een concept mag onvolledig zijn. */
export interface Afwijzingskeuze {
  readonly gronden: readonly Afwijzingsgrond[];
  /** Alleen bij `werkt niet mee`: wat de gemeente vroeg, en op welke dagen, de vroegste eerst. */
  readonly gevraagd: string | null;
  readonly gevraagdOp: readonly Kalenderdatum[];
  /** Steunt de afwijzing op gegevens die afwijken van wat de aanvrager zelf gaf (R-089)? Null zolang de consulent dat niet beantwoordde. */
  readonly steuntOpAfwijkendeGegevens: boolean | null;
}

export interface Afwijzingsinvoer {
  readonly gronden?: readonly string[] | null | undefined;
  readonly gevraagd?: string | null | undefined;
  readonly gevraagdOp?: readonly string[] | null | undefined;
  readonly steuntOpAfwijkendeGegevens?: boolean | null | undefined;
}

export type Grondfout = 'grond staat niet in de lijst' | 'grond dubbel';
export type Gevraagdfout =
  | 'wat er gevraagd is te lang'
  | 'te veel dagen'
  | 'dag van vragen is geen datum'
  | 'dag van vragen te vroeg'
  | 'dag van vragen in de toekomst';

const isGrond = (waarde: string): waarde is Afwijzingsgrond =>
  (AFWIJZINGSGRONDEN as readonly string[]).includes(waarde);

function leesDag(waarde: string): Kalenderdatum | undefined {
  try {
    return kalenderdatum(waarde.trim());
  } catch {
    return undefined;
  }
}

/** Altijd in de volgorde van de lijst: een andere volgorde van aanklikken is geen ander concept. */
export function leesGronden(
  gekozen: readonly string[],
): { readonly gronden: readonly Afwijzingsgrond[] } | { readonly fout: Grondfout } {
  if (!gekozen.every(isGrond)) return { fout: 'grond staat niet in de lijst' };
  if (new Set(gekozen).size !== gekozen.length) return { fout: 'grond dubbel' };
  return { gronden: AFWIJZINGSGRONDEN.filter((grond) => gekozen.includes(grond)) };
}

/** De rest van de keuze. Wat bij `werkt niet mee` hoort, telt niet zonder die grond. */
export function leesKeuze(
  gronden: readonly Afwijzingsgrond[],
  invoer: Afwijzingsinvoer,
  feiten: {
    /** Eerder kan de gemeente niets hebben gevraagd: de dag van de melding, of van de aanvraag. */
    readonly eersteDag: Kalenderdatum;
    readonly vandaag: Kalenderdatum;
  },
): { readonly keuze: Afwijzingskeuze } | { readonly fout: Gevraagdfout } {
  const vast = { gronden, steuntOpAfwijkendeGegevens: invoer.steuntOpAfwijkendeGegevens ?? null };
  if (!gronden.includes('werkt niet mee')) return { keuze: { ...vast, gevraagd: null, gevraagdOp: [] } };
  const gevraagd = (invoer.gevraagd ?? '').trim();
  if (gevraagd.length > GEVRAAGD_MAX) return { fout: 'wat er gevraagd is te lang' };
  const ingevuld = (invoer.gevraagdOp ?? []).filter((dag) => dag.trim() !== '');
  if (ingevuld.length > GEVRAAGD_OP_MAX) return { fout: 'te veel dagen' };
  const dagen = ingevuld.map(leesDag);
  if (!dagen.every((dag): dag is Kalenderdatum => dag !== undefined)) return { fout: 'dag van vragen is geen datum' };
  if (dagen.some((dag) => dag < feiten.eersteDag)) return { fout: 'dag van vragen te vroeg' };
  if (dagen.some((dag) => dag > feiten.vandaag)) return { fout: 'dag van vragen in de toekomst' };
  const gevraagdOp = [...new Set(dagen)].sort();
  return { keuze: { ...vast, gevraagd: gevraagd === '' ? null : gevraagd, gevraagdOp } };
}

export const DELEN_VAN_EEN_AFWIJZING = [
  'gronden',
  'motivering',
  'gevraagd',
  'gevraagdOp',
  'steuntOpAfwijkendeGegevens',
] as const;
export type DeelVanEenAfwijzing = (typeof DELEN_VAN_EEN_AFWIJZING)[number];

/** Wat ontbreekt om een afwijzing aan te bieden of vast te stellen; leeg als alles er is. */
export function ontbrekendBijAfwijzing(motivering: string | null, afwijzing: Afwijzingskeuze): DeelVanEenAfwijzing[] {
  const werktNietMee = afwijzing.gronden.includes('werkt niet mee');
  const leeg: Record<DeelVanEenAfwijzing, boolean> = {
    gronden: afwijzing.gronden.length === 0,
    motivering: motivering === null,
    gevraagd: werktNietMee && afwijzing.gevraagd === null,
    gevraagdOp: werktNietMee && afwijzing.gevraagdOp.length === 0,
    steuntOpAfwijkendeGegevens: afwijzing.steuntOpAfwijkendeGegevens === null,
  };
  return DELEN_VAN_EEN_AFWIJZING.filter((deel) => leeg[deel]);
}

export const zelfdeKeuze = (a: Afwijzingskeuze, b: Afwijzingskeuze): boolean =>
  a.gronden.join() === b.gronden.join() &&
  a.gevraagd === b.gevraagd &&
  a.gevraagdOp.join() === b.gevraagdOp.join() &&
  a.steuntOpAfwijkendeGegevens === b.steuntOpAfwijkendeGegevens;

/** Eén grond zoals ze in het besluit staat: wat ze betekent, met het artikel (B-007 art. 3:47). */
export interface Grondtekst {
  readonly grond: Afwijzingsgrond;
  readonly artikel: string;
  /** [P] De zin voor de inwoner; Matthijs stelt haar vast met de pull request. */
  readonly uitleg: string;
}

/** "a", "a en b" of "a, b en c". */
export const opsomming = (delen: readonly string[]): string =>
  delen.length < 2 ? (delen[0] ?? '') : `${delen.slice(0, -1).join(', ')} en ${delen.at(-1)}`;
