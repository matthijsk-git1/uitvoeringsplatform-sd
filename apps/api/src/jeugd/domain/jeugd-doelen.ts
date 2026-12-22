import type { Doelomschrijving } from '../../autorisatie/domain/doelomschrijving.js';

// R-005 en R-041 De doelen van Jeugd, en welke rol ze mag gebruiken (docs/context/jeugd/regels.md; ADR-0042, optie 3A).
// De doelen van de medewerkers komen met hun rollen in stap J4.

export const JEUGD_DOELEN = [
  {
    code: 'jeugdhulp aanvragen',
    domein: 'jeugd',
    grondslag: 'B-024, art. 7.4.0 lid 1, voor art. 2.3; B-007, art. 4:1',
    omschrijving: 'Een ouder vraagt jeugdhulp aan voor een kind over wie hij het gezag heeft.',
  },
  {
    code: 'jeugd zaak volgen',
    domein: 'jeugd',
    // [Q] Of een portaal vooraf mag vragen over welke kinderen iemand gezag heeft: de privacy officer toetst (R-037).
    grondslag: 'B-020, art. 15; B-058, art. 5 lid 4',
    omschrijving: 'Een ouder ziet de kinderen voor wie hij mag handelen, en hun aanvragen.',
  },
] as const satisfies readonly Doelomschrijving[];

type JeugdDoel = (typeof JEUGD_DOELEN)[number]['code'];

/** De doelen van Jeugd per rol. */
export const JEUGD_DOELEN_PER_ROL = {
  inwoner: ['jeugdhulp aanvragen', 'jeugd zaak volgen'],
} as const satisfies Readonly<Record<string, readonly JeugdDoel[]>>;
