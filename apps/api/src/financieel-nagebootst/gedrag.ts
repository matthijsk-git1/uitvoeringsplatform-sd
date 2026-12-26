import type { Systeemantwoord } from '../inkomen/application/financieel-systeem.js';

// Wat het nagebootste financiële systeem met een opdracht doet (ADR-0049, optie 5A). Standaard neemt het haar aan en voert het haar kort daarna uit. Een test of
// demo zet per kenmerk een ander gedrag klaar.

export const GEDRAGINGEN = [
  'uitvoeren',
  'alleen aannemen',
  'terugboeken',
  'weigeren om het rekeningnummer',
  'weigeren omdat het kenmerk bekend is',
  'weigeren zonder reden',
  /** Neemt de opdracht aan en voert haar uit, maar het antwoord op het aanbieden komt niet aan. Navragen lukt daarna wel (V-I9). */
  'geen antwoord',
  /** De opdracht komt niet aan, en er is ook geen antwoord. */
  'niet ontvangen',
] as const;
export type Gedrag = (typeof GEDRAGINGEN)[number];

const zonderReden = (stand: Systeemantwoord['stand']): Systeemantwoord => ({ stand, reden: null });

/** Alle standen tot nu toe, `verstreken` seconden na de ontvangst. Terugkomen duurt twee keer zo lang als uitvoeren. */
export function standenNa(gedrag: Gedrag, verstreken: number, uitvoerenNaSeconden: number): readonly Systeemantwoord[] {
  switch (gedrag) {
    case 'weigeren om het rekeningnummer':
      return [{ stand: 'geweigerd', reden: 'rekeningnummer' }];
    case 'weigeren omdat het kenmerk bekend is':
      return [{ stand: 'geweigerd', reden: 'kenmerk bekend' }];
    case 'weigeren zonder reden':
      return [zonderReden('geweigerd')];
    case 'alleen aannemen':
      return [zonderReden('aangenomen')];
    case 'uitvoeren':
    case 'terugboeken':
    case 'geen antwoord':
    case 'niet ontvangen': {
      const standen = [zonderReden('aangenomen')];
      if (verstreken >= uitvoerenNaSeconden) standen.push(zonderReden('uitgevoerd'));
      if (gedrag === 'terugboeken' && verstreken >= 2 * uitvoerenNaSeconden) standen.push(zonderReden('teruggeboekt'));
      return standen;
    }
  }
}
