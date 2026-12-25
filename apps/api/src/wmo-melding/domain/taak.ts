// Taken bij een melding (R-006 voor de taak `mogelijke dubbele persoon`, R-010 voor de taak `overdracht`, R-017 voor de
// taak `correctieverzoek`; ADR-0029; besluiten-briefing-d.md punt 12, 16 en 20). Eigen productregel [P]: een
// open taak hoort bij de melding, en de eigenaar is de consulent aan wie de melding nu is toegewezen. Zo
// gaan open taken vanzelf mee als de teamleider herverdeelt of overdraagt (GC-044, GC-047, GC-058); een
// taak ligt nooit bij iemand die geen toegang meer heeft (T3). Een afgehandelde taak hoort bij wie haar
// afhandelde. Eigenaar en status worden niet opgeslagen (migratie 0018).
//
// De taak `retourbericht` (R-032 van wmo-aanvraag; ADR-0038, optie 6A; migratie 0034) ontstaat als de aanbieder een
// toewijzingsbericht afkeurt, het retourbericht uitblijft, of het bericht na de retourtermijn nog door geen keten is
// aangenomen (`niet verzonden`; migratie 0042). Ze noemt de aanleiding en bij een afkeur de retourcodes,
// niets van de cliënt. [P] Ook bij een afgeronde melding telt een open taak: ze blijft bij de consulent van de melding.
//
// Van de taak `mogelijke dubbele persoon` staat in een lijst alleen dat ze er is: niets van de persoon of de kandidaat (R-006). Een `Taak`
// heeft daarom geen veld voor die twee. Vergelijken is een eigen vraag met een eigen auditregel (`dubbele-persoon-beoordelen.ts`).

export const TAAKSOORTEN = ['mogelijke dubbele persoon', 'overdracht', 'correctieverzoek', 'retourbericht'] as const;

/**
 * Waarom een taak `retourbericht` ontstond (R-032): het retourbericht keurde af, het bleef uit, of het bericht zelf
 * is na de retourtermijn nog niet verzonden (alleen transportfouten).
 */
export const AANLEIDINGEN_RETOURTAAK = ['afgekeurd', 'uitgebleven', 'niet verzonden'] as const;
export type AanleidingRetourtaak = (typeof AANLEIDINGEN_RETOURTAAK)[number];

/** Wat een taak `retourbericht` noemt: de aanleiding en, bij een afkeur, de retourcodes van de keten. */
export interface Retourtaak {
  readonly aanleiding: AanleidingRetourtaak;
  readonly retourcodes: readonly string[];
}

export function alsRetourtaak(aanleiding: string | null, retourcodes: readonly string[] | null): Retourtaak | null {
  const bekend = AANLEIDINGEN_RETOURTAAK.find((a) => a === aanleiding);
  return bekend === undefined ? null : { aanleiding: bekend, retourcodes: [...(retourcodes ?? [])] };
}

// Afgeleid, nooit opgeslagen in `taak`: een teruggestuurd besluit, een aangeboden besluit waarna de gemeente de toets of de
// ondertekening wijzigde of het product stopte (R-028 van wmo-aanvraag; de consulent merkt dat anders niet), en een vastgesteld besluit dat op de post moet (R-030 van
// wmo-aanvraag).
export type Taaksoort =
  (typeof TAAKSOORTEN)[number] | 'besluit teruggestuurd' | 'besluit opnieuw aanbieden' | 'besluit versturen';

export interface OpgeslagenTaak {
  readonly id: string;
  readonly soort: Taaksoort;
  /** Bij een taak `correctieverzoek` het verzoek, anders null. */
  readonly correctieverzoek: string | null;
  /** Bij een taak `retourbericht` de aanleiding en de retourcodes, anders null of afwezig. */
  readonly retourbericht?: Retourtaak | null;
  /** Wie de taak afhandelde en wanneer (ISO), of null als ze open is. */
  readonly afgehandeld: { readonly door: string; readonly tijdstip: string } | null;
}

export interface Taak {
  readonly id: string;
  readonly soort: Taaksoort;
  readonly correctieverzoek: string | null;
  /** Bij een taak `retourbericht` de aanleiding en de retourcodes, anders null. */
  readonly retourbericht: Retourtaak | null;
  readonly status: 'open' | 'afgehandeld';
  /** Afgeleid; null als een open taak bij een melding zonder toewijzing hoort. */
  readonly eigenaar: string | null;
}

export function taakVan(taak: OpgeslagenTaak, toegewezenAan: string | null): Taak {
  return {
    id: taak.id,
    soort: taak.soort,
    correctieverzoek: taak.correctieverzoek,
    retourbericht: taak.retourbericht ?? null,
    status: taak.afgehandeld === null ? 'open' : 'afgehandeld',
    eigenaar: taak.afgehandeld === null ? toegewezenAan : taak.afgehandeld.door,
  };
}

/**
 * R-010 (AUD-067): alleen de laatste overdracht is een open taak. Een nieuwe laat een oudere die niemand afhandelde vervallen; dat volgt uit de
 * volgorde en staat nergens (ADR-0029, aanvulling 2026-12-25). `taken` staan op volgorde van ontstaan. In SQL: `nietVervallen` in
 * `adapters/database/open-taak.ts`.
 */
export function zonderVervallenOverdracht<T extends Pick<OpgeslagenTaak, 'soort' | 'afgehandeld'>>(
  taken: readonly T[],
): T[] {
  const laatste = taken.findLast((t) => t.soort === 'overdracht');
  return taken.filter((t) => t.soort !== 'overdracht' || t.afgehandeld !== null || t === laatste);
}

export function alsTaaksoort(waarde: string): Taaksoort {
  const soort = TAAKSOORTEN.find((s) => s === waarde);
  if (soort === undefined) throw new Error(`Onbekende taaksoort: ${JSON.stringify(waarde)}`);
  return soort;
}
