// Taken bij een melding (R-010 voor de taak `overdracht`, R-017 voor de taak `correctieverzoek`; ADR-0029;
// besluiten-briefing-d.md punt 12, 16 en 20). Eigen productregel [P]: een
// open taak hoort bij de melding, en de eigenaar is de consulent aan wie de melding nu is toegewezen. Zo
// gaan open taken vanzelf mee als de teamleider herverdeelt of overdraagt (GC-044, GC-047, GC-058); een
// taak ligt nooit bij iemand die geen toegang meer heeft (T3). Een afgehandelde taak hoort bij wie haar
// afhandelde. Eigenaar en status worden niet opgeslagen (migratie 0018).

export const TAAKSOORTEN = ['overdracht', 'correctieverzoek'] as const;

export type Taaksoort = (typeof TAAKSOORTEN)[number];

export interface OpgeslagenTaak {
  readonly id: string;
  readonly soort: Taaksoort;
  /** Bij een taak `correctieverzoek` het verzoek, anders null. */
  readonly correctieverzoek: string | null;
  /** Wie de taak afhandelde en wanneer (ISO), of null als ze open is. */
  readonly afgehandeld: { readonly door: string; readonly tijdstip: string } | null;
}

export interface Taak {
  readonly id: string;
  readonly soort: Taaksoort;
  readonly correctieverzoek: string | null;
  readonly status: 'open' | 'afgehandeld';
  /** Afgeleid; null als een open taak bij een melding zonder toewijzing hoort. */
  readonly eigenaar: string | null;
}

export function taakVan(taak: OpgeslagenTaak, toegewezenAan: string | null): Taak {
  return {
    id: taak.id,
    soort: taak.soort,
    correctieverzoek: taak.correctieverzoek,
    status: taak.afgehandeld === null ? 'open' : 'afgehandeld',
    eigenaar: taak.afgehandeld === null ? toegewezenAan : taak.afgehandeld.door,
  };
}

export function alsTaaksoort(waarde: string): Taaksoort {
  const soort = TAAKSOORTEN.find((s) => s === waarde);
  if (soort === undefined) throw new Error(`Onbekende taaksoort: ${JSON.stringify(waarde)}`);
  return soort;
}
