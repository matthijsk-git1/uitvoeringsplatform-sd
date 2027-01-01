import type { Begin } from '../../doorlooptijd/domain/stap.js';
import { dagenPerStap, type Traject } from '../../doorlooptijd/domain/terugblik.js';
import {
  metStukken,
  metWissels,
  naAanbieden,
  type Stukkenperiode,
  type Wissel,
} from '../../doorlooptijd/domain/verloop.js';
import { dagenTussen, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Jeugdstap } from './stap.js';

// R-084 Hoelang de stappen van een aanvraag jeugdhulp duurden (docs/context/jeugd/regels.md; ADR-0053), zoals R-086 van wmo-melding.
// Eigen productregel [P], geen wettelijke eis.

/** Een aanvraag met een besluit dat bekend is. Er staat niets in over het kind, een ouder of een medewerker. */
export interface AfgerondeAanvraag {
  readonly ontvangenOp: Kalenderdatum;
  /** Op volgorde van tijd. */
  readonly wissels: readonly Wissel[];
  /** Op volgorde van tijd. */
  readonly aanbiedingen: readonly { readonly op: Kalenderdatum; readonly teruggestuurdOp: Kalenderdatum | null }[];
  /** Hoelang de gemeente op een aanvulling wachtte (R-094); null als dat niet zo was. */
  readonly stukken: Stukkenperiode | null;
  readonly vastgesteldOp: Kalenderdatum;
  readonly bekendOp: Kalenderdatum;
}

/** Van de ontvangst tot het besluit bekend was. Een open taak telt mee bij de stap waarin de aanvraag toen lag. */
export function trajectTotBesluit(zaak: AfgerondeAanvraag): Traject<Jeugdstap> {
  const verloop: Begin<Jeugdstap>[] = [
    { stap: 'voorbereiden', sinds: zaak.ontvangenOp },
    ...naAanbieden<Jeugdstap>(
      zaak.aanbiedingen.map((a) => ({ ...a, daarna: [{ stap: 'vaststellen', sinds: a.op }] })),
      'voorbereiden',
    ),
    ...(zaak.bekendOp > zaak.vastgesteldOp ? [{ stap: 'versturen', sinds: zaak.vastgesteldOp } as const] : []),
  ];
  const metWachten = metStukken<Jeugdstap>(verloop, zaak.stukken, { voorbereiden: 'voorbereiden', stukken: 'stukken' });
  return {
    klaarOp: zaak.bekendOp,
    dagen: dagenPerStap(metWissels(metWachten, zaak.wissels, 'toewijzen'), zaak.bekendOp),
  };
}

/** Van de bekendmaking tot de aanbieder de toewijzing goedkeurde, ook als hij haar eerst afkeurde. */
export const trajectAntwoord = (bekendOp: Kalenderdatum, goedgekeurdOp: Kalenderdatum): Traject<Jeugdstap> => ({
  klaarOp: goedgekeurdOp,
  dagen: new Map([['antwoord', Math.max(0, dagenTussen(bekendOp, goedgekeurdOp))]]),
});
