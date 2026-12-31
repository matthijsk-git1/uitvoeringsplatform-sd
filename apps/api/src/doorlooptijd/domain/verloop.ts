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

/** De vraag om stukken, en de dag waarop de termijn weer ging lopen: alles was er, of de inwoner was te laat. */
export interface Stukkenperiode {
  readonly gevraagdOp: Kalenderdatum;
  readonly einde: Kalenderdatum;
}

/**
 * Legt het wachten op stukken over het voorbereiden. De consulent kan om stukken vragen na het terugsturen, en bij Inkomen een besluit aanbieden terwijl de
 * vraag nog loopt. Een aangeboden besluit ligt bij een ander, ook als de vraag dan nog loopt: zo telt de stand van nu ook. `verloop` staat op volgorde van tijd.
 */
export function metStukken<S extends string>(
  verloop: readonly Begin<S>[],
  periode: Stukkenperiode | null,
  { voorbereiden, stukken }: { readonly voorbereiden: S; readonly stukken: S },
): Begin<S>[] {
  if (periode === null) return [...verloop];
  const { gevraagdOp, einde } = periode;
  const dagen = [...new Set([...verloop.map((b) => b.sinds), gevraagdOp, einde])].sort();
  return dagen.map((sinds) => {
    const stap = verloop.findLast((b) => b.sinds <= sinds)?.stap ?? voorbereiden;
    const wacht = stap === voorbereiden && gevraagdOp <= sinds && sinds < einde;
    return { stap: wacht ? stukken : stap, sinds };
  });
}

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
