import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalBeslistermijn } from './beslistermijn.js';

// R-037 De ontvangstbevestiging van een aanvraag jeugdhulp (docs/context/jeugd/regels.md).
// - De datum van ontvangst en de uiterste beslisdatum (R-038; B-007 art. 4:13).
// - B-024, Jeugdwet art. 2.5 lid 1 [F]: het college informeert tijdig over de vertrouwenspersoon.
// - B-024 art. 2.6 lid 1 [F]: jeugdhulp is bereikbaar bij onmiddellijke nood.
// [P] De twee teksten over de vertrouwenspersoon en acute nood zijn een voorstel; [Q] Matthijs stelt ze vast.

export interface Ontvangstbevestiging {
  readonly regel: 'R-037';
  readonly datumVanOntvangst: Kalenderdatum;
  readonly beslissing: { readonly einddatum: Kalenderdatum; readonly uitleg: string };
  readonly vertrouwenspersoon: { readonly uitleg: string };
  readonly acuteNood: { readonly uitleg: string };
  readonly bronnen: readonly string[];
}

export const VERTROUWENSPERSOON =
  'U en uw kind kunnen met vragen of klachten over jeugdhulp terecht bij een vertrouwenspersoon (Jeugdwet, art. 2.5). ' +
  'De gemeente vertelt u hoe u die bereikt.';

export const ACUTE_NOOD =
  'Kan de hulp niet wachten? Wacht dan niet op het besluit, maar bel de gemeente. Is er direct gevaar? Bel 112.';

export function bevestigOntvangst(datumVanOntvangst: Kalenderdatum): Ontvangstbevestiging {
  const termijn = bepaalBeslistermijn(datumVanOntvangst);
  return {
    regel: 'R-037',
    datumVanOntvangst,
    beslissing: { einddatum: termijn.einddatum, uitleg: termijn.uitleg },
    vertrouwenspersoon: { uitleg: VERTROUWENSPERSOON },
    acuteNood: { uitleg: ACUTE_NOOD },
    bronnen: [...new Set(['B-007', 'B-024', ...termijn.bronnen])],
  };
}
