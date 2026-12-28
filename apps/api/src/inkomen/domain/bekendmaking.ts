import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { zesWekenVanaf } from '../../kalender/domain/zes-weken.js';

// R-068 Een besluit bekendmaken (docs/context/inkomen/regels.md; ADR-0047).
// - B-007 art. 3:40 en 3:41 lid 1 [F]: een besluit werkt pas na bekendmaking, door toezending of uitreiking.
// - B-007 art. 2:8 [F]: via het portaal alleen als de inwoner daarmee instemde. Dan is vaststellen ook bekendmaken; anders verstuurt de consulent de
//   brief, en maakt de dag van verzending het besluit bekend [P], zoals bij de Wmo en Jeugd (ADR-0031).
// - B-007 art. 6:7 en 6:8 lid 1 [F]: zes weken bezwaar, vanaf de dag na de bekendmaking. [A] De laatste dag schuift volgens de Algemene termijnenwet.

export const BEKENDMAKINGSKANALEN = ['portaal', 'post'] as const;
export type Bekendmakingskanaal = (typeof BEKENDMAKINGSKANALEN)[number];

export interface Bekendmaking {
  readonly kanaal: Bekendmakingskanaal;
  readonly bekendgemaaktOp: Kalenderdatum;
  /** De laatste dag waarop bezwaar kan. */
  readonly bezwaarTot: Kalenderdatum;
}

export const kanaalBij = (aanvraag: { readonly instemmingPortaalOp: string | null }): Bekendmakingskanaal =>
  aanvraag.instemmingPortaalOp === null ? 'post' : 'portaal';

/** Buiten de feestdagentabel een fout, geen gok (ADR-0015). */
export const maakBekend = (kanaal: Bekendmakingskanaal, dag: Kalenderdatum): Bekendmaking => ({
  kanaal,
  bekendgemaaktOp: dag,
  bezwaarTot: zesWekenVanaf(dag).laatsteDag,
});
