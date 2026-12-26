import { type Kalenderdatum, kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import { type Centen, centen, minderMaarNietOnderNul } from './centen.js';
import { eersteDagVanDeMaand } from './parameters.js';

// R-065 De draagkracht staat één keer per periode vast, en elke aanvraag in die periode verbruikt er een deel van
// (docs/context/inkomen/regels.md; ADR-0048, aanvulling 2026-12-26).
// - B-073 art. 35 lid 1 [F]: het college bepaalt begin en duur van de periode.
// - B-098 art. 8 [F]: een voorbeeld van een gemeente die de draagkracht één keer per periode aftrekt.
// - Begin op de eerste dag van de maand van aanvraag, en geen nieuwe periode zolang er een loopt: eigen productregel [P] (U4).

export interface Draagkrachtperiode {
  readonly begin: Kalenderdatum;
  /** De laatste dag van de periode. */
  readonly einde: Kalenderdatum;
}

/** De periode die een aanvraag van deze dag opent. */
export function nieuwePeriode(aangevraagdOp: Kalenderdatum, maanden: number): Draagkrachtperiode {
  const begin = eersteDagVanDeMaand(aangevraagdOp);
  const maandenSindsNul = Number(begin.slice(0, 4)) * 12 + Number(begin.slice(5, 7)) - 1 + maanden;
  const jaar = String(Math.trunc(maandenSindsNul / 12)).padStart(4, '0');
  const maand = String((maandenSindsNul % 12) + 1).padStart(2, '0');
  return { begin, einde: plusDagen(kalenderdatum(`${jaar}-${maand}-01`), -1) };
}

/** De periode waar deze dag in valt, of null: dan opent de aanvraag een nieuwe. */
export function lopendePeriode<P extends Draagkrachtperiode>(perioden: readonly P[], dag: Kalenderdatum): P | null {
  return perioden.find((p) => p.begin <= dag && dag <= p.einde) ?? null;
}

/** Wat er van de draagkracht over is na het verbruik door eerdere besluiten en andere bijzondere kosten; nooit minder dan nul. */
export function nogOver(draagkracht: Centen, verbruik: readonly Centen[]): Centen {
  return minderMaarNietOnderNul(draagkracht, centen(verbruik.reduce((som, bedrag) => som + bedrag, 0)));
}
