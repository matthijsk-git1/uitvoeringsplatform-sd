import { type Kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import {
  parameterfout,
  PARAMETERNAMEN,
  PARAMETERS,
  type Parameternaam,
  type Parameterniveau,
  type Parameterrij,
} from './parameters.js';

// R-065 en R-066 Bedragen en percentages invoeren (docs/context/inkomen/regels.md; ADR-0048). Eigen productregels [P].
// - Er komt alleen iets bij. Een andere waarde, bron of periode is een correctie: een nieuwe rij, en de laatst geregistreerde telt.
// - Elke naam hoort bij precies één niveau. Landelijke bedragen komen uit één bestand voor alle gemeenten, het beleid uit het
//   inrichtingsbestand van de gemeente.
// - Een eigen drempelbedrag boven het landelijke wordt hier geweigerd, en bij het rekenen nog eens (J7; `kiesParameters`).
// - Dertig dagen vooruit is te zien wat er afloopt: zonder rij wordt er niet gerekend.

export type Parameterinvoer = Omit<Parameterrij, 'id' | 'geregistreerdOp' | 'vervalt'>;

type Periode = Pick<Parameterrij, 'naam' | 'geldtVan' | 'geldtTotEnMet'>;

const overlapt = (a: Periode, b: Periode): boolean =>
  a.naam === b.naam && a.geldtVan <= b.geldtTotEnMet && b.geldtVan <= a.geldtTotEnMet;

const gelijk = (a: Parameterinvoer, b: Parameterinvoer): boolean =>
  a.naam === b.naam &&
  a.waarde === b.waarde &&
  a.geldtVan === b.geldtVan &&
  a.geldtTotEnMet === b.geldtTotEnMet &&
  a.bron === b.bron;

const later = (a: Parameterrij, b: Parameterrij): boolean => a.geregistreerdOp.getTime() > b.geregistreerdOp.getTime();

/** De namen die een niveau moet hebben om te kunnen rekenen. */
export const verplichteNamen = (niveau: Parameterniveau): readonly Parameternaam[] =>
  PARAMETERNAMEN.filter((naam) => PARAMETERS[naam].niveau === niveau && !PARAMETERS[naam].magOntbreken);

/** Wat er aan een lijst zelf niet klopt. Leeg: de lijst is te gebruiken. */
export function invoerfouten(rijen: readonly Parameterinvoer[], niveau: Parameterniveau): string[] {
  const uit: string[] = [];
  for (const [i, rij] of rijen.entries()) {
    const { naam, geldtVan } = rij;
    if (PARAMETERS[naam].niveau !== niveau) {
      uit.push(`${naam} is van niveau ${PARAMETERS[naam].niveau}, niet ${niveau}`);
      continue;
    }
    const fout = parameterfout(naam, rij.waarde);
    if (fout !== null) uit.push(fout);
    if (rij.geldtTotEnMet < geldtVan) {
      uit.push(`${naam} vanaf ${geldtVan}: het einde ligt vóór het begin`);
      continue;
    }
    for (const ander of rijen.slice(i + 1).filter((r) => overlapt(rij, r))) {
      uit.push(`${naam}: de perioden vanaf ${geldtVan} en vanaf ${ander.geldtVan} overlappen`);
    }
  }
  for (const naam of verplichteNamen(niveau)) {
    if (!rijen.some((r) => r.naam === naam)) uit.push(`${naam} ontbreekt`);
  }
  return uit;
}

/** De laatst geregistreerde rij die een dag van deze periode raakt. */
export const laatsteOver = (rijen: readonly Parameterrij[], periode: Periode): Parameterrij | undefined =>
  rijen
    .filter((r) => overlapt(r, periode))
    .reduce<Parameterrij | undefined>((a, b) => (a === undefined || later(b, a) ? b : a), undefined);

/** Wat er bij moet, zodat voor elke periode uit de lijst precies die rij telt. */
export function nieuweRijen(
  staand: readonly Parameterrij[],
  gewenst: readonly Parameterinvoer[],
): readonly Parameterinvoer[] {
  return gewenst.filter((g) => {
    const nu = laatsteOver(staand, g);
    return nu === undefined || nu.vervalt || !gelijk(nu, g);
  });
}

/** Rijen die nog tellen, niet in de lijst staan, en er ook niet door worden vervangen. */
export function blijftGelden(
  staand: readonly Parameterrij[],
  gewenst: readonly Parameterinvoer[],
): readonly Parameterrij[] {
  return staand.filter(
    (r) =>
      !r.vervalt &&
      !gewenst.some((g) => overlapt(g, r)) &&
      !staand.some((ander) => overlapt(ander, r) && later(ander, r)),
  );
}

export type Aandachtspunt = { readonly naam: Parameternaam } & (
  { readonly soort: 'loopt af' | 'begint nog'; readonly dag: Kalenderdatum } | { readonly soort: 'ontbreekt' }
);

const VOORUIT_IN_DAGEN = 30;

/** Per naam wat er vandaag niet geldt, of binnen dertig dagen niet meer. */
export function aandacht(
  rijen: readonly Periode[],
  namen: readonly Parameternaam[],
  vandaag: Kalenderdatum,
): readonly Aandachtspunt[] {
  return namen.flatMap((naam): Aandachtspunt[] => {
    const eigen = rijen.filter((r) => r.naam === naam);
    const rijOp = (dag: Kalenderdatum) => eigen.find((r) => r.geldtVan <= dag && dag <= r.geldtTotEnMet);
    const grens = plusDagen(vandaag, VOORUIT_IN_DAGEN);
    let laatste: Kalenderdatum | undefined;
    for (let rij = rijOp(vandaag); rij !== undefined; rij = rijOp(plusDagen(laatste, 1))) {
      laatste = rij.geldtTotEnMet;
      if (laatste >= grens) return [];
    }
    if (laatste !== undefined) return [{ naam, soort: 'loopt af', dag: laatste }];
    const [begin] = eigen
      .map((r) => r.geldtVan)
      .filter((dag) => dag > vandaag)
      .sort();
    return begin === undefined ? [{ naam, soort: 'ontbreekt' }] : [{ naam, soort: 'begint nog', dag: begin }];
  });
}

/** Elk eigen drempelbedrag dat boven het landelijke van dezelfde periode ligt. */
export function teHoogDrempelbedrag(
  staand: readonly Parameterrij[],
  gewenst: readonly Parameterinvoer[],
): readonly Parameterinvoer[] {
  const landelijk = staand.filter((r) => r.naam === 'drempelbedrag' && !staand.some((ander) => vervangt(ander, r)));
  return gewenst.filter(
    (g) =>
      g.naam === 'eigen drempelbedrag' &&
      landelijk.some((r) => overlapt({ ...g, naam: 'drempelbedrag' }, r) && g.waarde > r.waarde),
  );
}

/** `a` is later geregistreerd en geldt op elke dag van `b`: dan telt `b` nergens meer. */
const vervangt = (a: Parameterrij, b: Parameterrij): boolean =>
  a.naam === b.naam && a.geldtVan <= b.geldtVan && b.geldtTotEnMet <= a.geldtTotEnMet && later(a, b);
