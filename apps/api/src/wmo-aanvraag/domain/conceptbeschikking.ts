import { type Kalenderdatum, kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import type { Voorziening } from './aanvraag.js';

// R-028 Besluit voorbereiden en R-029 Toetsen (docs/context/wmo-aanvraag/regels.md; ADR-0037).
// De conceptbeschikking komt uit één vast sjabloon [P] (besluit 7). Het systeem vult de vaste blokken: de aanvraag,
// het wettelijk voorschrift (B-001 art. 2.3.5), de rechtsmiddelen (B-007 art. 3:45, 6:7), namens wie (B-007 art.
// 10:10) en de verwijzing naar het verstrekte verslag. De consulent vult de motivering (B-007 art. 3:46), de
// ingangsdatum, de einddatum en de omvang (B-002, R-031). Het systeem toetst alleen de vorm, geen criteria.
// De stand wordt afgeleid uit wat er is gebeurd (ADR-0037, optie 2A), niet apart bijgehouden.

/** De versie van het sjabloon; ze gaat mee in de beschikking (R-030). */
export const SJABLOONVERSIE = '2026-12';

export const TOETSINSTELLINGEN = ['altijd', 'nooit'] as const;
export type Toetsinstelling = (typeof TOETSINSTELLINGEN)[number];

export const STANDEN = ['concept', 'wacht op toets', 'teruggestuurd', 'wacht op vaststellen', 'bekendgemaakt'] as const;
export type Stand = (typeof STANDEN)[number];

export type Toetsuitkomst = 'goedgekeurd' | 'teruggestuurd';

/** Zoals de motivering van het verslag: ruim, maar begrensd (dreigingsmodel `besluit.md` BS-D2). */
export const MOTIVERING_MAX = 10_000;
const KORTE_TEKST_MAX = 40;

export interface Omvang {
  /** Een positief geheel getal. */
  readonly volume: number | null;
  /** Vrije korte tekst, zoals `uur`. [Q] De codelijsten van B-002 volgen in fase C. */
  readonly eenheid: string | null;
  /** Vrije korte tekst, zoals `per week`. */
  readonly frequentie: string | null;
}

/** Wat de consulent invult (R-028). Een concept mag onvolledig zijn. */
export interface Conceptinhoud {
  /** Vrije tekst met persoonsgegevens: nooit loggen. */
  readonly motivering: string | null;
  readonly ingangsdatum: Kalenderdatum | null;
  readonly einddatum: Kalenderdatum | null;
  readonly omvang: Omvang;
}

export interface Conceptinvoer {
  readonly motivering?: string | null | undefined;
  readonly ingangsdatum?: string | null | undefined;
  readonly einddatum?: string | null | undefined;
  readonly omvang?:
    | {
        readonly volume?: number | null | undefined;
        readonly eenheid?: string | null | undefined;
        readonly frequentie?: string | null | undefined;
      }
    | null
    | undefined;
}

export type Conceptfout =
  | 'motivering te lang'
  | 'ingangsdatum is geen datum'
  | 'einddatum is geen datum'
  | 'einddatum voor de ingangsdatum'
  | 'volume is geen positief geheel getal'
  | 'eenheid te lang'
  | 'frequentie te lang';

const tekst = (waarde: string | null | undefined): string | null => {
  const schoon = (waarde ?? '').trim();
  return schoon === '' ? null : schoon;
};

function datum(waarde: string | null | undefined): Kalenderdatum | null | 'ongeldig' {
  const schoon = tekst(waarde);
  if (schoon === null) return null;
  try {
    return kalenderdatum(schoon);
  } catch {
    return 'ongeldig';
  }
}

/** De vorm van een concept; leeg mag, fout niet. [A] De einddatum ligt niet vóór de ingangsdatum (R-028). */
export function toetsConceptinvoer(
  invoer: Conceptinvoer,
): { readonly geldig: true; readonly inhoud: Conceptinhoud } | { readonly geldig: false; readonly fout: Conceptfout } {
  const motivering = tekst(invoer.motivering);
  if (motivering !== null && motivering.length > MOTIVERING_MAX) return { geldig: false, fout: 'motivering te lang' };
  const ingangsdatum = datum(invoer.ingangsdatum);
  if (ingangsdatum === 'ongeldig') return { geldig: false, fout: 'ingangsdatum is geen datum' };
  const einddatum = datum(invoer.einddatum);
  if (einddatum === 'ongeldig') return { geldig: false, fout: 'einddatum is geen datum' };
  if (ingangsdatum !== null && einddatum !== null && einddatum < ingangsdatum) {
    return { geldig: false, fout: 'einddatum voor de ingangsdatum' };
  }
  const volume = invoer.omvang?.volume ?? null;
  if (volume !== null && (!Number.isInteger(volume) || volume <= 0 || volume > 9999)) {
    return { geldig: false, fout: 'volume is geen positief geheel getal' };
  }
  const eenheid = tekst(invoer.omvang?.eenheid);
  if (eenheid !== null && eenheid.length > KORTE_TEKST_MAX) return { geldig: false, fout: 'eenheid te lang' };
  const frequentie = tekst(invoer.omvang?.frequentie);
  if (frequentie !== null && frequentie.length > KORTE_TEKST_MAX) return { geldig: false, fout: 'frequentie te lang' };
  return { geldig: true, inhoud: { motivering, ingangsdatum, einddatum, omvang: { volume, eenheid, frequentie } } };
}

export const VERPLICHTE_DELEN = ['motivering', 'ingangsdatum', 'einddatum', 'omvang'] as const;
export type VerplichtDeel = (typeof VERPLICHTE_DELEN)[number];

/** Wat ontbreekt om aan te bieden of vast te stellen (R-028, R-030); leeg als alles er is. */
export function ontbrekendeDelen(inhoud: Conceptinhoud): VerplichtDeel[] {
  const { volume, eenheid, frequentie } = inhoud.omvang;
  return VERPLICHTE_DELEN.filter((deel) =>
    deel === 'omvang' ? volume === null || eenheid === null || frequentie === null : inhoud[deel] === null,
  );
}

export function zelfdeInhoud(a: Conceptinhoud, b: Conceptinhoud): boolean {
  return (
    a.motivering === b.motivering &&
    a.ingangsdatum === b.ingangsdatum &&
    a.einddatum === b.einddatum &&
    a.omvang.volume === b.omvang.volume &&
    a.omvang.eenheid === b.omvang.eenheid &&
    a.omvang.frequentie === b.omvang.frequentie
  );
}

/** Wat er met de laatste versie van het concept is gebeurd. */
export interface Verloop {
  readonly toets: Toetsinstelling;
  /** Is de beschikking vastgesteld en bekendgemaakt (R-030)? */
  readonly bekendgemaakt: boolean;
  /** Is de laatste versie aangeboden? Een nieuwe versie is dat nog niet, ook niet na een goedkeuring (R-029). */
  readonly aangeboden: boolean;
  /** De uitkomst van de toets op die aanbieding, of null. */
  readonly uitkomst: Toetsuitkomst | null;
}

/**
 * De stand van de conceptbeschikking (R-029), afgeleid. Bij de instelling `nooit` wacht een aangeboden versie meteen
 * op vaststellen. De toets gaat over de versie zoals ze is aangeboden: een nieuwe versie is weer `concept`.
 */
export function standVan(verloop: Verloop): Stand {
  if (verloop.bekendgemaakt) return 'bekendgemaakt';
  if (!verloop.aangeboden) return 'concept';
  if (verloop.uitkomst === 'teruggestuurd') return 'teruggestuurd';
  if (verloop.toets === 'nooit' || verloop.uitkomst === 'goedgekeurd') return 'wacht op vaststellen';
  return 'wacht op toets';
}

/**
 * De toetser is nooit wie het besluit voorbereidde [P]: wie een versie van deze conceptbeschikking opsloeg of aanbood
 * (R-029; dreigingsmodel `besluit.md` BS-E1).
 */
export function isEigenZaak(toetser: string, voorbereiders: readonly string[]): boolean {
  return voorbereiders.includes(toetser);
}

/** De vaste blokken van het sjabloon (R-028): door het systeem gevuld, niet te wijzigen. */
export interface VasteBlokken {
  readonly sjabloonversie: string;
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: Voorziening;
  readonly uitkomst: 'toekenning in natura';
  readonly wettelijkVoorschrift: string;
  readonly rechtsmiddelen: string;
  /** Null als de functie niet is ingesteld; dan weigert vaststellen (R-030, V-E18). */
  readonly namens: string | null;
  readonly mandaatbesluit: string | null;
  /** De verwijzing naar het verstrekte verslag; null als er geen is (R-028, open vraag). */
  readonly verslag: { readonly versie: number; readonly verstrektOp: string } | null;
}

export function vasteBlokken(gegevens: {
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: Voorziening;
  /** De naam van de gemeente zoals ze op de beschikking staat. */
  readonly gemeente: string;
  readonly functie: string | null;
  readonly mandaatbesluit: string | null;
  readonly verslag: { readonly versie: number; readonly verstrektOp: string } | null;
}): VasteBlokken {
  const college = `het college van burgemeester en wethouders van ${gegevens.gemeente}`;
  return {
    sjabloonversie: SJABLOONVERSIE,
    aanvraagdatum: gegevens.aanvraagdatum,
    voorziening: { id: gegevens.voorziening.id, naam: gegevens.voorziening.naam },
    // Stap 8 kent alleen toe, in natura (besluit 7 en 10).
    uitkomst: 'toekenning in natura',
    wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5',
    rechtsmiddelen: `U kunt binnen zes weken na de dag waarop dit besluit is bekendgemaakt bezwaar maken bij ${college} (Awb, art. 6:7 en 3:45).`,
    namens: gegevens.functie === null ? null : `namens ${college}, ${gegevens.functie}`,
    mandaatbesluit: gegevens.mandaatbesluit,
    verslag: gegevens.verslag === null ? null : { ...gegevens.verslag },
  };
}
