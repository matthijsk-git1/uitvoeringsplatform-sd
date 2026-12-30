import { laatsteOordeel } from '../../archief/domain/vernietigingslijst.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type BewaringVanInkomensdossier, GEEN_CATEGORIE } from './bewaring.js';
import { type Inkomensoordeel, plaatsVanDossier } from './vernietigingslijst.js';

// R-073 Wanneer het commando van het beheer een dossier bijzondere bijstand vernietigt (docs/context/inkomen/regels.md; ADR-0041, aanvulling 2026-12-27). Dezelfde
// lezing als de lijst van de teamleider, op de klok van nu. Zoals R-036 van archief.
// Vernietigen als de bewaartermijn voorbij is: B-022 art. 5.3. Het akkoord vooraf: eigen productregel [P].

/** Waarom het commando een dossier weigert te vernietigen. */
export type Weigerreden = 'geen akkoord' | 'niet aan de beurt' | 'terugvordering';

export type Vernietigbesluit =
  | {
      readonly besluit: 'vernietigen';
      readonly bewaring: BewaringVanInkomensdossier;
      readonly akkoord: Inkomensoordeel;
    }
  | { readonly besluit: 'weigeren'; readonly reden: Weigerreden }
  /** Het dossier staat niet op de lijst en niemand gaf akkoord: het commando heeft er niets mee te doen. */
  | { readonly besluit: 'overslaan' };

export interface GeslotenDossier {
  readonly bewaring: BewaringVanInkomensdossier | typeof GEEN_CATEGORIE;
  /** Het tijdstip van de laatste sluiting, ISO. */
  readonly geslotenOp: string;
}

/**
 * Null: het dossier is open. Wie akkoord gaf op een dossier dat nu niet weg mag, krijgt de reden te zien; staat er geen akkoord, dan valt er alleen iets te melden
 * als het dossier op controle wacht.
 */
export function besluitOverDossier(
  dossier: GeslotenDossier | null,
  oordelen: readonly Inkomensoordeel[],
  vandaag: Kalenderdatum,
): Vernietigbesluit {
  const laatste = laatsteOordeel(oordelen, vandaag);
  const nietOpDeLijst = (reden: Weigerreden): Vernietigbesluit =>
    laatste?.oordeel === 'akkoord' ? { besluit: 'weigeren', reden } : { besluit: 'overslaan' };
  if (dossier === null) return nietOpDeLijst('niet aan de beurt');
  const plaats = plaatsVanDossier(dossier.bewaring, dossier.geslotenOp, oordelen, vandaag);
  if (!plaats.opDeLijst) return nietOpDeLijst(plaats.reden === 'vordering' ? 'terugvordering' : 'niet aan de beurt');
  // Op de lijst staat een dossier alleen met een categorie, en met de stand `akkoord` alleen als het laatste oordeel dat is.
  if (plaats.stand !== 'akkoord' || dossier.bewaring === GEEN_CATEGORIE || laatste === null) {
    return { besluit: 'weigeren', reden: 'geen akkoord' };
  }
  return { besluit: 'vernietigen', bewaring: dossier.bewaring, akkoord: laatste };
}
