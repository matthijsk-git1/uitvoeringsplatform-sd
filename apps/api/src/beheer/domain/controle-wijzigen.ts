import { type Controle, type Controlerij, laatsteNummer, staatAan } from '../../controle/domain/controle.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Beheerfout } from './beheer.js';

// R-078 De beheerder zet een controle zelf aan (docs/context/wmo-melding/regels.md; ADR-0052, aanvulling 2026-12-29, deel 3; akkoord van Matthijs op
// 2026-12-29). Eigen productregel [P]. Uitzetten, en intrekken wat gepland staat, vraagt een tweede persoon: daar is hier geen handeling voor. Vandaag
// komt binnen als parameter.

/** De controle gaat vandaag of later aan, op een dag waarop ze anders uit zou staan. */
export function magControleAan(
  rijen: readonly Controlerij[],
  controle: Controle,
  ingangsdag: Kalenderdatum,
  vandaag: Kalenderdatum,
): Beheerfout | null {
  if (ingangsdag < vandaag) return 'dag in het verleden';
  return staatAan(rijen, controle, ingangsdag) ? 'niets veranderd' : null;
}

/** Vastleggen: ook de stand die de beheerder zag, moet nog kloppen. Anders overschrijft hij wat een ander intussen deed. */
export const magControleAanzetten = (
  rijen: readonly Controlerij[],
  controle: Controle,
  gezien: number,
  ingangsdag: Kalenderdatum,
  vandaag: Kalenderdatum,
): Beheerfout | null =>
  gezien === laatsteNummer(rijen, controle)
    ? magControleAan(rijen, controle, ingangsdag, vandaag)
    : 'intussen gewijzigd';

/** Aangeboden besluiten van de Wmo die nog op een antwoord wachten. Alleen een aantal, geen zaken (BE-I1). */
export interface AangebodenBesluiten {
  readonly metToets: boolean;
  readonly aantal: number;
}

export interface Controlegevolgen {
  /** Hoeveel aangeboden besluiten er op de ingangsdag hoogstens vervallen (R-028 van wmo-aanvraag). Alleen de toets doet dat. */
  readonly vervalt: number;
}

export const controlegevolgen = (controle: Controle, aangeboden: readonly AangebodenBesluiten[]): Controlegevolgen => ({
  vervalt:
    controle === 'toets' ? aangeboden.filter((a) => !a.metToets).reduce((som, { aantal }) => som + aantal, 0) : 0,
});
