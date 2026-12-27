import { laatsteOordeel } from '../../archief/domain/vernietigingslijst.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type BewaringVanInkomensdossier, GEEN_CATEGORIE } from './bewaring.js';

// R-073 Welke dossiers bijzondere bijstand op de vernietigingslijst staan (docs/context/inkomen/regels.md; ADR-0041, aanvulling 2026-12-27). Afgeleid, nooit
// opgeslagen (ADR-0029). Zoals R-035 van archief, met drie verschillen:
// - Een akkoord hoort bij één sluiting. Ging het dossier daarna open, dan geldt het nooit meer, ook niet na opnieuw sluiten.
// - Na een terugvordering staat het dossier niet op de lijst: het systeem weet niet of er is betaald [P] (A2).
// - Een akkoord zegt ook dat er geen bezwaar of beroep loopt [P] (A4). Dat staat bij het oordeel; hier telt alleen dát er een akkoord is.

/** Een oordeel van de inkomensteamleider, zoals het is vastgelegd. */
export interface Inkomensoordeel {
  /** Oplopend; het hoogste is het laatste. */
  readonly volgnummer: number;
  readonly oordeel: 'akkoord' | 'uitzondering';
  /** In Nederlandse tijd. */
  readonly dag: Kalenderdatum;
  /** Welke sluiting de teamleider beoordeelde: haar tijdstip, ISO. */
  readonly geslotenOp: string;
  /** Alleen bij een uitzondering: tot en met deze dag staat het dossier niet op de lijst. */
  readonly einddatum: Kalenderdatum | null;
}

export type StandOpDeLijst = 'wacht op controle' | 'akkoord';

export type PlaatsVanDossier =
  | { readonly opDeLijst: true; readonly stand: StandOpDeLijst }
  | {
      readonly opDeLijst: false;
      readonly reden: 'geen categorie' | 'termijn loopt nog' | 'vordering' | 'uitgezonderd';
    };

/** Op de vroegste dag zelf staat het dossier er nog niet; de dag erna wel. */
export function plaatsVanDossier(
  bewaring: BewaringVanInkomensdossier | typeof GEEN_CATEGORIE,
  /** Het tijdstip van de laatste sluiting, ISO. */
  geslotenOp: string,
  oordelen: readonly Inkomensoordeel[],
  vandaag: Kalenderdatum,
): PlaatsVanDossier {
  if (bewaring === GEEN_CATEGORIE) return { opDeLijst: false, reden: 'geen categorie' };
  const { vroegsteDagVanVernietigen: vroegste, houdtTegen } = bewaring;
  if (vroegste >= vandaag) return { opDeLijst: false, reden: 'termijn loopt nog' };
  if (houdtTegen !== null) return { opDeLijst: false, reden: houdtTegen };
  const oordeel = laatsteOordeel(oordelen, vandaag);
  if (oordeel?.oordeel === 'uitzondering' && oordeel.einddatum !== null && vandaag <= oordeel.einddatum) {
    return { opDeLijst: false, reden: 'uitgezonderd' };
  }
  // Verlengde de gemeente de termijn na het akkoord, dan viel dat akkoord te vroeg en oordeelt de teamleider opnieuw.
  const geldt = oordeel?.oordeel === 'akkoord' && oordeel.geslotenOp === geslotenOp && oordeel.dag > vroegste;
  return { opDeLijst: true, stand: geldt ? 'akkoord' : 'wacht op controle' };
}
