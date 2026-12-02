// R-006 Koppelen van een persoon (docs/context/wmo-melding/regels.md).
// Eigen productregel [P]: ADR-0024 P1 en P4; besluiten Q5, Q6 en K5 in
// docs/context/wmo-melding/besluiten-golden-cases-personen.md. B-001 art. 5.2.9 lid 3 en 5: het
// college stelt het BSN vast, een BSN uit de BRP volstaat [F]; lid 6: zonder BSN in ieder geval
// achternaam, voornamen, geboortedatum, postcode en huisnummer [F]. Het BSN beslist; op naam koppelt
// het systeem nooit zelf.

/** Een BSN als waarde: negen cijfers die de elfproef halen (R-006; B-033, B-034). */
export type Bsn = string & { readonly __bsn: unique symbol };

// De gewichten van de elfproef, per cijfer van links naar rechts (B-034): 9 tot en met 2, en -1 voor het laatste.
const GEWICHTEN = [9, 8, 7, 6, 5, 4, 3, 2, -1] as const;

/**
 * De elfproef van het BSN (R-006). [F] B-034 (RvIG, Logisch ontwerp BRPk, versie 2024.Q1): met de cijfers s0 tot en
 * met s8 is 9*s0 + 8*s1 + 7*s2 + 6*s3 + 5*s4 + 4*s5 + 3*s6 + 2*s7 - 1*s8 deelbaar door 11. Verwacht negen cijfers;
 * iets anders haalt de proef niet.
 */
export function haaltElfproef(negenCijfers: string): boolean {
  if (!/^[0-9]{9}$/.test(negenCijfers)) return false;
  const som = GEWICHTEN.reduce((totaal, gewicht, i) => totaal + gewicht * Number(negenCijfers[i]), 0);
  return som % 11 === 0;
}

/**
 * Is dit de vorm van een BSN (R-006)? [F] B-033 (RvIG, Beheervoorziening BSN): elk BSN heeft negen cijfers en haalt
 * de elfproef; een nummer dat de elfproef niet haalt, is geen BSN. De vorm zegt niet dat het nummer is uitgegeven of
 * dat de gemeente de persoon kent. [F] B-034 kent ook acht cijfers, met een voorloopnul in de proef; ons contract
 * vraagt negen cijfers, met de voorloopnul erbij.
 */
export function isBsn(waarde: string): boolean {
  return haaltElfproef(waarde);
}

export function parseBsn(waarde: string): Bsn {
  // Het BSN zelf komt nooit in een foutmelding (ADR-0024 P4).
  if (!isBsn(waarde)) throw new Error('Geen geldig BSN: verwacht negen cijfers die de elfproef halen');
  return waarde as Bsn;
}

/** De gegevens van B-001 art. 5.2.9 lid 6, als er geen BSN is. */
export interface GegevensZonderBsn {
  readonly achternaam: string;
  readonly voornamen: string;
  /** JJJJ-MM-DD */
  readonly geboortedatum: string;
  readonly postcode: string;
  readonly huisnummer: string;
}

/** Wat voor de persoon is ontvangen: een BSN (uit DigiD of BRP), of alleen de gegevens. */
export type OntvangenIdentiteit =
  { readonly soort: 'bsn'; readonly bsn: Bsn } | { readonly soort: 'zonder bsn'; readonly gegevens: GegevensZonderBsn };

/** Een persoon die al in de gemeentedatabase staat, met wat de regel nodig heeft. */
export interface BestaandePersoon {
  readonly id: string;
  readonly bsn: Bsn | null;
  readonly achternaam: string | null;
  readonly geboortedatum: string | null;
}

/** Waarop een koppeling rust; zo vastgelegd bij de betrokkenheid, zonder kopie van het BSN. */
export type Koppelgrond = 'gelijk BSN' | 'geen bestaande persoon met dit BSN' | 'zonder BSN';

export type Koppelbeslissing =
  | {
      readonly regel: 'R-006';
      readonly uitkomst: 'bestaande persoon';
      readonly persoon: string;
      readonly grond: 'gelijk BSN';
    }
  | {
      readonly regel: 'R-006';
      readonly uitkomst: 'nieuwe persoon';
      readonly grond: 'geen bestaande persoon met dit BSN';
    }
  | {
      readonly regel: 'R-006';
      readonly uitkomst: 'nieuwe persoon zonder BSN';
      readonly grond: 'zonder BSN';
      /** Personen met exact dezelfde achternaam en geboortedatum (Q5): een taak, geen koppeling. */
      readonly mogelijkeDubbels: readonly string[];
    };

/** Twee personen met hetzelfde BSN in één gemeente: niet kiezen en niet samenvoegen (RG3). */
export class MeerPersonenMetHetzelfdeBsn extends Error {
  constructor() {
    super('Meer dan één persoon met hetzelfde BSN');
    this.name = 'MeerPersonenMetHetzelfdeBsn';
  }
}

export function beslisKoppeling(
  identiteit: OntvangenIdentiteit,
  bestaand: readonly BestaandePersoon[],
): Koppelbeslissing {
  if (identiteit.soort === 'bsn') {
    // Q6: alleen het BSN telt; een gelijke naam en geboortedatum met een ander BSN is een ander persoon.
    const gelijk = bestaand.filter((p) => p.bsn === identiteit.bsn);
    if (gelijk.length > 1) throw new MeerPersonenMetHetzelfdeBsn();
    const [persoon] = gelijk;
    return persoon
      ? { regel: 'R-006', uitkomst: 'bestaande persoon', persoon: persoon.id, grond: 'gelijk BSN' }
      : { regel: 'R-006', uitkomst: 'nieuwe persoon', grond: 'geen bestaande persoon met dit BSN' };
  }

  // Q5: exact dezelfde achternaam en geboortedatum; het adres telt niet, want mensen verhuizen.
  // [Q] Normalisatie van namen (V8) is nog open: hier exact gelijk.
  const { achternaam, geboortedatum } = identiteit.gegevens;
  const mogelijkeDubbels = bestaand
    .filter((p) => p.achternaam === achternaam && p.geboortedatum === geboortedatum)
    .map((p) => p.id);
  return { regel: 'R-006', uitkomst: 'nieuwe persoon zonder BSN', grond: 'zonder BSN', mogelijkeDubbels };
}
