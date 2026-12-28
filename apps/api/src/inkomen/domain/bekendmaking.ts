import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { zesWekenVanaf } from '../../kalender/domain/zes-weken.js';

// R-068 Een besluit bekendmaken (docs/context/inkomen/regels.md; ADR-0047).
// - B-007 art. 3:40 en 3:41 lid 1 [F]: een besluit werkt pas na bekendmaking, door toezending of uitreiking.
// - B-007 art. 2:8 [F]: via het portaal alleen als de inwoner daarmee instemde. Dan is vaststellen ook bekendmaken; anders verstuurt de consulent de
//   brief, en maakt de dag van verzending het besluit bekend [P], zoals bij de Wmo en Jeugd (ADR-0031).
// - Klopte de vastgelegde dag van verzending niet, dan telt de verbeterde dag: de wet kijkt naar de toezending, niet naar wat iemand intypte. Beide blijven staan
//   [P] (V-I33). [Q] J20: of de inwoner op de eerste, latere laatste dag mag afgaan.
// - B-007 art. 6:7 en 6:8 lid 1 [F]: zes weken bezwaar, vanaf de dag na de bekendmaking. [A] De laatste dag schuift volgens de Algemene termijnenwet.

export const BEKENDMAKINGSKANALEN = ['portaal', 'post'] as const;
export type Bekendmakingskanaal = (typeof BEKENDMAKINGSKANALEN)[number];

export interface Bekendmaking {
  readonly kanaal: Bekendmakingskanaal;
  readonly bekendgemaaktOp: Kalenderdatum;
  /** De laatste dag waarop bezwaar kan. */
  readonly bezwaarTot: Kalenderdatum;
}

/** Een dag die niet klopte en daarom is vervangen; ze blijft zichtbaar (V-I33). */
export interface EerdereVerzenddag extends Pick<Bekendmaking, 'bekendgemaaktOp' | 'bezwaarTot'> {
  readonly verbeterdOp: Kalenderdatum;
}

/** Hoe het besluit nu als bekendgemaakt geldt, met elke dag die er eerder stond, oudste eerst. */
export interface GeldendeBekendmaking extends Bekendmaking {
  readonly eerder: readonly EerdereVerzenddag[];
}

/** De reden is vrije tekst van een medewerker: de inwoner krijgt haar niet. */
export interface BekendmakingVoorDeConsulent extends Bekendmaking {
  readonly eerder: readonly (EerdereVerzenddag & { readonly reden: string })[];
}

/** De dag die in de plaats komt van de dag ervoor. */
export interface Verzendverbetering extends Pick<Bekendmaking, 'bekendgemaaktOp' | 'bezwaarTot'> {
  readonly verbeterdOp: Kalenderdatum;
  readonly reden: string;
}

export const MAX_VERBETERREDEN = 500;

export const kanaalBij = (aanvraag: { readonly instemmingPortaalOp: string | null }): Bekendmakingskanaal =>
  aanvraag.instemmingPortaalOp === null ? 'post' : 'portaal';

/** Buiten de feestdagentabel een fout, geen gok (ADR-0015). */
export const maakBekend = (kanaal: Bekendmakingskanaal, dag: Kalenderdatum): Bekendmaking => ({
  kanaal,
  bekendgemaaktOp: dag,
  bezwaarTot: zesWekenVanaf(dag).laatsteDag,
});

/** Bezwaar kan tot en met de laatste dag van alle besluiten samen; null zolang er geen is bekendgemaakt. */
export const laatsteBezwaardag = (bekend: readonly Pick<Bekendmaking, 'bezwaarTot'>[]): Kalenderdatum | null =>
  bekend.reduce<Kalenderdatum | null>((laatste, { bezwaarTot }) => {
    return laatste === null || bezwaarTot > laatste ? bezwaarTot : laatste;
  }, null);

/** De laatste verbetering geldt. */
export function naVerbetering(
  eerste: Bekendmaking,
  verbeteringen: readonly Verzendverbetering[],
): BekendmakingVoorDeConsulent {
  let nu = eerste;
  const eerder: BekendmakingVoorDeConsulent['eerder'][number][] = [];
  for (const { bekendgemaaktOp, bezwaarTot, verbeterdOp, reden } of verbeteringen) {
    eerder.push({ bekendgemaaktOp: nu.bekendgemaaktOp, bezwaarTot: nu.bezwaarTot, verbeterdOp, reden });
    nu = { kanaal: eerste.kanaal, bekendgemaaktOp, bezwaarTot };
  }
  return { kanaal: nu.kanaal, bekendgemaaktOp: nu.bekendgemaaktOp, bezwaarTot: nu.bezwaarTot, eerder };
}

export const voorDeInwoner = (bekendmaking: BekendmakingVoorDeConsulent): GeldendeBekendmaking => ({
  ...bekendmaking,
  eerder: bekendmaking.eerder.map(({ bekendgemaaktOp, bezwaarTot, verbeterdOp }) => ({
    bekendgemaaktOp,
    bezwaarTot,
    verbeterdOp,
  })),
});

export type Verbeterfout = 'verzenddag niet veranderd' | 'geen reden' | 'reden te lang';

/** Waarom deze verbetering niet kan, of null. Of de dag zelf kan, toetst `toetsVerzenddag`. */
export function verbeterfout(
  nu: Pick<Bekendmaking, 'bekendgemaaktOp'>,
  dag: Kalenderdatum,
  reden: string,
): Verbeterfout | null {
  if (nu.bekendgemaaktOp === dag) return 'verzenddag niet veranderd';
  if (reden.trim() === '') return 'geen reden';
  return reden.length > MAX_VERBETERREDEN ? 'reden te lang' : null;
}
