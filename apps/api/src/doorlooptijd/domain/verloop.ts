import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Begin, laatsteDag } from './stap.js';

// Het verloop van een afgeronde zaak: welke stappen ze doorliep, en wanneer (R-086 van wmo-melding; ADR-0053). Voor elk domein gelijk.
// Eigen productregel [P], geen wettelijke eis.

/** Een zaak kreeg een consulent, of verloor hem doordat ze naar een ander team ging. */
export interface Wissel {
  readonly op: Kalenderdatum;
  readonly metConsulent: boolean;
}

/** Een aanbieding, en of ze werd teruggestuurd. Staat dat er niet, en volgt er een nieuwe, dan verviel ze. */
export interface Aanbieding<S extends string> {
  readonly op: Kalenderdatum;
  /** De stappen na het aanbieden, met de dag waarop ze begonnen. */
  readonly daarna: readonly Begin<S>[];
  readonly teruggestuurdOp: Kalenderdatum | null;
}

/**
 * De stappen vanaf het aanbieden. Een aanbieding die verviel, telt niet als wachten op een ander: wanneer dat gebeurde is niet bekend, en de consulent
 * moest het voorstel wijzigen. Zo telt de stand van nu ook.
 */
export const naAanbieden = <S extends string>(
  aanbiedingen: readonly Aanbieding<S>[],
  voorbereiden: S,
): readonly Begin<S>[] =>
  aanbiedingen.flatMap(({ op, daarna, teruggestuurdOp }, i) => {
    if (teruggestuurdOp !== null) return [...daarna, { stap: voorbereiden, sinds: teruggestuurdOp }];
    return i === aanbiedingen.length - 1 ? daarna : [{ stap: voorbereiden, sinds: op }];
  });

/**
 * Legt de dagen zonder consulent over het verloop: dan wachtte de zaak op een teamleider, in welke stap ze ook was. Zonder vastgelegde wissels had ze er
 * altijd een. `verloop` staat op volgorde van het werk; een dag die eerder ligt dan de vorige, schuift op.
 */
export function metWissels<S extends string>(
  verloop: readonly Begin<S>[],
  wissels: readonly Wissel[],
  toewijzen: S,
): Begin<S>[] {
  const [eerste] = verloop;
  if (eerste === undefined) return [];
  let dag = eerste.sinds;
  const stappen = verloop.map(({ stap, sinds }) => ({ stap, sinds: (dag = laatsteDag(dag, sinds)) }));
  let consulent = wissels.length === 0;
  let stap = eerste.stap;
  const uit: Begin<S>[] = [];
  const dagen = [...new Set([...stappen.map((s) => s.sinds), ...wissels.map((w) => laatsteDag(eerste.sinds, w.op))])];
  for (const sinds of dagen.sort()) {
    // Van elke dag telt hoe hij eindigde.
    stap = stappen.findLast((s) => s.sinds === sinds)?.stap ?? stap;
    consulent = wissels.findLast((w) => laatsteDag(eerste.sinds, w.op) === sinds)?.metConsulent ?? consulent;
    uit.push({ stap: consulent ? stap : toewijzen, sinds });
  }
  return uit;
}
