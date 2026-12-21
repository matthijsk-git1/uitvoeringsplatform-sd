import type { Doel } from './doel.js';

// R-005 Doel van een raadpleging of handeling: welk doel bij welke rol past (ADR-0024 P6).
// Eigen productregel [P]: besluiten Q1 en K1 in
// docs/context/wmo-melding/besluiten-golden-cases-personen.md. De rol komt uit het token, of is de
// vaste rol van de systeemactor of van de beheerrol. Een doel dat bij geen rol staat (`afstemmen met ander domein`),
// past nu bij niemand. `levering door aanbieder` hoort sinds stap 9 bij de systeemactor (ADR-0038, optie 1A; R-031). De rollen `beheerder` en `beheer` komen uit ADR-0035 (BH1, BH7),
// `toetser` en `besluitvormer` uit ADR-0037 (optie 3A en 6A; R-029 en R-030 in docs/context/wmo-aanvraag/regels.md).

/**
 * `beheer` is de vaste rol van de beheerrol van de database (actortype `beheer` in de audit): de beheerscripts,
 * `scripts/lokaal.sh` en de testdrivers. Die hebben geen token; een token met deze rol is ongeldig.
 */
export const ROLLEN = [
  'consulent',
  'teamleider',
  'toetser',
  'besluitvormer',
  'inwoner',
  'beheerder',
  'systeem',
  'beheer',
] as const;

export type Rol = (typeof ROLLEN)[number];

export const DOELEN_PER_ROL = {
  consulent: ['onderzoek', 'besluit voorbereiden', 'persoon koppelen', 'contact vastleggen', 'melding ontvangen'],
  // De teamleider koppelt niet (Q1). De vernietigingslijst controleren: ADR-0041, optie 2A (R-035).
  teamleider: ['termijnen bewaken', 'werk verdelen', 'bewaartermijn bewaken'],
  // Elk één doel, en geen doel van een ander: wie toetst of besluit, bereidt daarmee niet voor (besluit 5 en 7).
  toetser: ['besluit toetsen'],
  besluitvormer: ['besluit nemen'],
  inwoner: [
    'eigen zaak volgen',
    'melden',
    'eigen melding volgen',
    'reageren op eigen zaak',
    'persoonlijk plan indienen',
    'aanvraag doen',
  ],
  // Het automatische koppelen (K1) en verdelen (besluiten-briefing-c.md punt 11; ADR-0027), en de
  // kennisgeving per e-mail (ADR-0031), en de toewijzing voor de aanbieder (ADR-0038, optie 1A; R-031 in
  // docs/context/wmo-aanvraag/regels.md).
  systeem: ['persoon koppelen', 'werk verdelen', 'kennisgeving sturen', 'levering door aanbieder'],
  // Teams, medewerkers en lidmaatschappen inrichten (R-023, ADR-0035).
  beheerder: ['toegang inrichten'],
  // De beheerrol: teams als testgegevens (lokaal.sh, de testdrivers), en back-up en herstel (ADR-0035, BH7), en het
  // vernietigen als beheercommando (ADR-0041, optie 6A; R-036 in docs/context/archief/regels.md).
  beheer: ['toegang inrichten', 'gegevens veiligstellen', 'bewaartermijn bewaken'],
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

/** Een actor met rollen, zoals een vaste systeemactor. Alleen een intern ID, geen persoonsgegevens. */
export interface ActorMetRollen {
  readonly id: string;
  readonly rollen: readonly string[];
}

/** Het doel past bij geen van de rollen van de actor (R-005). */
export class DoelNietToegestaan extends Error {
  constructor(actor: ActorMetRollen, doel: Doel) {
    super(
      `De actor ${actor.id} (rollen: ${actor.rollen.join(', ') || 'geen'}) mag niet met het doel '${doel}' (R-005)`,
    );
    this.name = 'DoelNietToegestaan';
  }
}

/**
 * Eist dat het doel bij een van de rollen van de actor past (R-005), en geeft die rol. Anders een fout.
 * Elke systeemactor roept dit aan bij het opstarten: zonder zijn doel start hij niet.
 */
export function eisDoel(actor: ActorMetRollen, doel: Doel): Rol {
  const { rol } = toetsDoel(actor.rollen, doel);
  if (rol === null) throw new DoelNietToegestaan(actor, doel);
  return rol;
}
