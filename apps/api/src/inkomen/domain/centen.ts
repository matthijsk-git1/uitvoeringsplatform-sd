// R-067 Geld is een geheel aantal centen, nooit een getal met een komma (docs/context/inkomen/regels.md; ADR-0048). Eigen productregel [P].

declare const merk: unique symbol;

/** Een bedrag in hele centen, nul of meer. */
export type Centen = number & { readonly [merk]: 'Centen' };

/** Het hoogste bedrag dat in een kolom `integer` past. */
export const HOOGSTE_BEDRAG = 2_147_483_647;

export function centen(waarde: number): Centen {
  if (!Number.isInteger(waarde) || waarde < 0 || waarde > HOOGSTE_BEDRAG) {
    // De waarde staat er niet bij: een bedrag over een inwoner hoort niet in een log (R-072).
    throw new Error('Een bedrag is een geheel aantal centen, nul of meer, dat in de database past');
  }
  return waarde as Centen;
}

export const GEEN_GELD = centen(0);

export const som = (bedragen: readonly Centen[]): Centen =>
  centen(bedragen.reduce((totaal, bedrag) => totaal + bedrag, 0));

/** Wat er van `a` overblijft na aftrek van `b`, en nooit minder dan nul. */
export function minderMaarNietOnderNul(a: Centen, b: Centen): Centen {
  return centen(Math.max(0, a - b));
}

/** Bijvoorbeeld "€ 1.448,05". */
export function formatteerBedrag(bedrag: Centen): string {
  const euros = String(Math.trunc(bedrag / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
  return `€ ${euros},${String(bedrag % 100).padStart(2, '0')}`;
}
