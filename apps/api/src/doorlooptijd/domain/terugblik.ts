import { dagenTussen, type Kalenderdatum, plusDagen, plusMaanden } from '../../kalender/domain/kalenderdatum.js';
import { type Begin, laatsteDag } from './stap.js';

// Hoelang de stappen van afgeronde zaken duurden (R-086 van wmo-melding; ADR-0053). Eigen productregel [P], geen wettelijke eis. Voor elk domein
// gelijk; elk domein leidt zelf het verloop van een zaak af. Het gaat over de stap, nooit over een medewerker.

export const MAANDEN_TERUG = 3;
/** Bij minder zaken bepaalt één zaak het cijfer, en zegt het in een klein team iets over één medewerker. */
export const MINSTE_AANTAL = 5;

/**
 * De dagen per stap van een zaak die op `tot` klaar was. Het verloop staat op volgorde van tijd. Kwam een zaak vaker in dezelfde stap, dan tellen de
 * rondes bij elkaar op. Wat er na `tot` nog gebeurde, zoals een ander team, hoort er niet meer bij.
 */
export function dagenPerStap<S extends string>(verloop: readonly Begin<S>[], tot: Kalenderdatum): Map<S, number> {
  const uit = new Map<S, number>();
  let begin = verloop[0]?.sinds ?? tot;
  const totEinde = verloop.filter(({ sinds }, i) => i === 0 || sinds <= tot);
  totEinde.forEach(({ stap }, i) => {
    // Nooit terug in de tijd: een dag die later is vastgelegd dan hij gold, telt niet dubbel.
    const einde = laatsteDag(begin, totEinde[i + 1]?.sinds ?? tot);
    uit.set(stap, (uit.get(stap) ?? 0) + dagenTussen(begin, einde));
    begin = einde;
  });
  return uit;
}

/** Een afgerond deel van een zaak: van de ontvangst tot het besluit bekend was, of één stap daarna. */
export interface Traject<S extends string> {
  readonly klaarOp: Kalenderdatum;
  readonly dagen: ReadonlyMap<S, number>;
}

export interface Duur {
  readonly aantal: number;
  /** De middelste zaak: de helft duurde zo lang of korter. */
  readonly meestal: number;
  /** Negen van de tien zaken waren binnen dit aantal dagen klaar. */
  readonly negenVanTien: number;
}

/** Null bij minder dan `MINSTE_AANTAL` zaken; ook het aantal staat er dan niet bij. */
export function duurVan(dagen: readonly number[]): Duur | null {
  if (dagen.length < MINSTE_AANTAL) return null;
  const opVolgorde = [...dagen].sort((a, b) => a - b);
  // Altijd de duur van een echte zaak, geen gemiddelde van twee.
  const bij = (tiende: number) => opVolgorde[Math.ceil((dagen.length * tiende) / 10) - 1] ?? 0;
  return { aantal: dagen.length, meestal: bij(5), negenVanTien: bij(9) };
}

export interface Terugblik<S extends string> {
  /** Van de ontvangst tot het besluit bekend was. */
  readonly geheel: Duur | null;
  /** Het deel van `geheel` waarin de zaak niet op de inwoner wachtte. */
  readonly gemeente: Duur | null;
  readonly inwoner: Duur | null;
  readonly stappen: ReadonlyMap<S, Duur | null>;
}

const som = (dagen: Iterable<number>) => [...dagen].reduce((a, b) => a + b, 0);

/** De eerste dag die meetelt. */
export const terugblikVanaf = (peildatum: Kalenderdatum): Kalenderdatum =>
  plusDagen(plusMaanden(peildatum, -MAANDEN_TERUG), 1);

/** Alleen wat klaar kwam in de laatste drie maanden, tot en met de peildatum. `naBesluit` telt wel per stap, maar niet in het geheel. */
export function terugblikOp<S extends string>(
  totBesluit: readonly Traject<S>[],
  naBesluit: readonly Traject<S>[],
  wachtOp: Readonly<Record<S, string>>,
  peildatum: Kalenderdatum,
): Terugblik<S> {
  const vanaf = terugblikVanaf(peildatum);
  const telt = (t: Traject<S>) => t.klaarOp >= vanaf && t.klaarOp <= peildatum;
  const besluiten = totBesluit.filter(telt);
  const bijInwoner = (t: Traject<S>) => som([...t.dagen].flatMap(([s, n]) => (wachtOp[s] === 'inwoner' ? [n] : [])));
  const alle = [...besluiten, ...naBesluit.filter(telt)];
  return {
    geheel: duurVan(besluiten.map((t) => som(t.dagen.values()))),
    gemeente: duurVan(besluiten.map((t) => som(t.dagen.values()) - bijInwoner(t))),
    inwoner: duurVan(besluiten.map(bijInwoner)),
    stappen: new Map(
      (Object.keys(wachtOp) as S[]).map((stap) => [stap, duurVan(alle.flatMap((t) => t.dagen.get(stap) ?? []))]),
    ),
  };
}
