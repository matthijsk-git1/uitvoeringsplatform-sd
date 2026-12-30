import { INKOMEN_DOELEN_PER_ROL } from '../../inkomen/domain/inkomen-doelen.js';
import { JEUGD_DOELEN_PER_ROL } from '../../jeugd/domain/jeugd-doelen.js';
import { WMO_DOELEN_PER_ROL } from '../../wmo-melding/domain/wmo-doelen.js';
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
  'jeugdconsulent',
  'jeugdteamleider',
  'jeugdbesluitvormer',
  'inkomensconsulent',
  'inkomensteamleider',
  'inkomensbesluitvormer',
  'uitkeringsadministrateur',
  'inwoner',
  'beheerder',
  'goedkeurder',
  'systeem',
  'beheer',
] as const;

export type Rol = (typeof ROLLEN)[number];

/** De gedeelde doelen per rol en die van elk domein samen (ADR-0042, optie 3A). */
export const DOELEN_PER_ROL = {
  consulent: [...WMO_DOELEN_PER_ROL.consulent, 'persoon koppelen'],
  // De teamleider koppelt niet (Q1). De vernietigingslijst controleren: ADR-0041, optie 2A (R-035).
  teamleider: [...WMO_DOELEN_PER_ROL.teamleider, 'bewaartermijn bewaken'],
  toetser: WMO_DOELEN_PER_ROL.toetser,
  besluitvormer: WMO_DOELEN_PER_ROL.besluitvormer,
  // Eigen rollen voor Jeugd, elk met alleen doelen van Jeugd (ADR-0042, optie 2A; R-041 van jeugd).
  jeugdconsulent: JEUGD_DOELEN_PER_ROL.jeugdconsulent,
  jeugdteamleider: JEUGD_DOELEN_PER_ROL.jeugdteamleider,
  jeugdbesluitvormer: JEUGD_DOELEN_PER_ROL.jeugdbesluitvormer,
  // Ook Inkomen heeft eigen rollen met alleen eigen doelen (R-072 van inkomen; AUD-104).
  inkomensconsulent: INKOMEN_DOELEN_PER_ROL.inkomensconsulent,
  inkomensteamleider: INKOMEN_DOELEN_PER_ROL.inkomensteamleider,
  inkomensbesluitvormer: INKOMEN_DOELEN_PER_ROL.inkomensbesluitvormer,
  uitkeringsadministrateur: INKOMEN_DOELEN_PER_ROL.uitkeringsadministrateur,
  inwoner: [
    'eigen zaak volgen',
    ...WMO_DOELEN_PER_ROL.inwoner,
    ...JEUGD_DOELEN_PER_ROL.inwoner,
    ...INKOMEN_DOELEN_PER_ROL.inwoner,
  ],
  // Het automatische koppelen (K1), en de kennisgeving per e-mail (ADR-0031).
  systeem: [
    'persoon koppelen',
    'kennisgeving sturen',
    ...WMO_DOELEN_PER_ROL.systeem,
    ...JEUGD_DOELEN_PER_ROL.systeem,
    ...INKOMEN_DOELEN_PER_ROL.systeem,
  ],
  // Teams, medewerkers en lidmaatschappen inrichten, en kiezen welk team nieuwe zaken krijgt (R-023, ADR-0035).
  beheerder: ['toegang inrichten', 'inrichting beheren'],
  // Beoordelen wat een beheerder voorstelt, en verder niets (R-079; ADR-0052, aanvulling 2026-12-29, deel 4).
  goedkeurder: ['inrichting goedkeuren'],
  // De beheerrol: teams als testgegevens (lokaal.sh, de testdrivers), en back-up en herstel (ADR-0035, BH7), en het
  // vernietigen als beheercommando (ADR-0041, optie 6A; R-036 in docs/context/archief/regels.md).
  beheer: [
    'toegang inrichten',
    'inrichting beheren',
    'gegevens veiligstellen',
    'bewaartermijn bewaken',
    ...INKOMEN_DOELEN_PER_ROL.beheer,
  ],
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
