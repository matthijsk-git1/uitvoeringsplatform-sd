// Wat de werkplek uit de URL leest: welk scherm (het pad) en welke peildatum. Gewone links en volledige
// paginaladingen; geen router. Welk pad bij welk scherm hoort, staat in de tabel in `App.tsx`.

const datumVorm = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Een peildatum uit de URL, alleen in de vorm JJJJ-MM-DD; anders geen. De API valideert hem
 * opnieuw. Bedoeld voor tests en demo's met een vaste datum [P].
 */
export function leesPeildatum(zoek: string): string | undefined {
  const waarde = new URLSearchParams(zoek).get('peildatum');
  return waarde && datumVorm.test(waarde) ? waarde : undefined;
}

export function metPeildatum(pad: string, peildatum: string | undefined): string {
  return peildatum ? `${pad}?peildatum=${encodeURIComponent(peildatum)}` : pad;
}

/** De delen van een patroon met `:naam`: bij `/meldingen/:id` is dat `{ id: string }`. */
export type Padparameters<P extends string> = P extends `${string}:${infer Naam}/${infer Rest}`
  ? { [K in Naam]: string } & Padparameters<`/${Rest}`>
  : P extends `${string}:${infer Naam}`
    ? { [K in Naam]: string }
    : Record<never, never>;

/**
 * Past het pad op het patroon (`/`, `/meldingen/:id`)? Dan de delen met `:naam`, gedecodeerd; anders undefined.
 * Een `/` aan het eind telt niet mee; een leeg deel past niet op `:naam`.
 */
export function leesPad<P extends string>(patroon: P, pad: string): Padparameters<P> | undefined {
  const zonderSlash = (p: string) => (p.length > 1 ? p.replace(/\/$/, '') : p);
  const verwacht = zonderSlash(patroon).split('/');
  const delen = zonderSlash(pad).split('/');
  if (verwacht.length !== delen.length) return undefined;
  const parameters: Record<string, string> = {};
  for (const [i, deel] of verwacht.entries()) {
    const gegeven = delen[i] ?? '';
    if (!deel.startsWith(':')) {
      if (deel !== gegeven) return undefined;
      continue;
    }
    if (gegeven === '') return undefined;
    try {
      parameters[deel.slice(1)] = decodeURIComponent(gegeven);
    } catch {
      return undefined; // geen geldige codering, zoals `%E0`
    }
  }
  return parameters as Padparameters<P>;
}
