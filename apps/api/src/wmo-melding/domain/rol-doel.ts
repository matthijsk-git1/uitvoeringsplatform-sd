import type { Doel } from './doel.js';

// R-005 Doel van een raadpleging of handeling: welk doel bij welke rol past (ADR-0024 P6).
// Eigen productregel [P]: besluiten Q1 en K1 in
// docs/context/wmo-melding/besluiten-golden-cases-personen.md. De rol komt uit het token, of is de
// vaste rol van de systeemactor. Een doel dat bij geen rol staat (`levering door aanbieder`,
// `afstemmen met ander domein`), past nu bij niemand.

export const ROLLEN = ['consulent', 'teamleider', 'inwoner', 'systeem'] as const;

export type Rol = (typeof ROLLEN)[number];

export const DOELEN_PER_ROL = {
  consulent: ['onderzoek', 'besluit voorbereiden', 'persoon koppelen', 'contact vastleggen', 'melding ontvangen'],
  // De teamleider koppelt niet (Q1).
  teamleider: ['termijnen bewaken', 'werk verdelen'],
  inwoner: [
    'eigen zaak volgen',
    'melden',
    'eigen melding volgen',
    'reageren op eigen zaak',
    'persoonlijk plan indienen',
  ],
  // Het automatische koppelen (K1) en verdelen (besluiten-briefing-c.md punt 11; ADR-0027), en de
  // kennisgeving per e-mail (ADR-0031).
  systeem: ['persoon koppelen', 'werk verdelen', 'kennisgeving sturen'],
} as const satisfies Readonly<Record<Rol, readonly Doel[]>>;

export interface DoeltoetsUitkomst {
  readonly regel: 'R-005';
  readonly toegestaan: boolean;
  /** De rol die het doel toestaat, of null als geen van de rollen dat doet. */
  readonly rol: Rol | null;
}

/** Past het doel bij een van de rollen? Onbekende rollen tellen niet mee. */
export function toetsDoel(rollen: readonly string[], doel: Doel): DoeltoetsUitkomst {
  const rol = ROLLEN.find((r) => rollen.includes(r) && (DOELEN_PER_ROL[r] as readonly Doel[]).includes(doel)) ?? null;
  return { regel: 'R-005', toegestaan: rol !== null, rol };
}
