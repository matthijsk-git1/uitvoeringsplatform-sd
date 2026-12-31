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
import type { Stap } from './stap.js';

// R-086 Hoelang de stappen van een melding duurden (docs/context/wmo-melding/regels.md; ADR-0053). Eigen productregel [P], geen wettelijke eis.

/** Een melding met een besluit dat bekend is. Er staat niets in over de inwoner of een medewerker. */
export interface AfgerondeZaak {
  readonly ontvangenOp: Kalenderdatum;
  /** Op volgorde van tijd. */
  readonly wissels: readonly Wissel[];
  /** De dagen waarop een versie van het verslag is verstrekt. */
  readonly verslagen: readonly Kalenderdatum[];
  readonly aanvraagOp: Kalenderdatum;
  /** Hoelang de gemeente op een aanvulling wachtte (R-090 van wmo-aanvraag); null als dat niet zo was. */
  readonly stukken: Stukkenperiode | null;
  /** Op volgorde van tijd. `toetsen` zegt of de gemeente toen toetste. */
  readonly aanbiedingen: readonly {
    readonly op: Kalenderdatum;
    readonly toetsen: boolean;
    readonly toets: { readonly op: Kalenderdatum; readonly goedgekeurd: boolean } | null;
  }[];
  readonly vastgesteldOp: Kalenderdatum;
  readonly bekendOp: Kalenderdatum;
}

/** Van de ontvangst tot het besluit bekend was. Een open taak telt mee bij de stap waarin de zaak toen lag. */
export function trajectTotBesluit(zaak: AfgerondeZaak): Traject<Stap> {
  const verslagOp = zaak.verslagen.filter((op) => op <= zaak.aanvraagOp);
  const verloop: Begin<Stap>[] = [
    { stap: 'onderzoek', sinds: zaak.ontvangenOp },
    ...verslagOp.map((sinds) => ({ stap: 'aanvraag', sinds }) as const),
    { stap: 'voorbereiden', sinds: zaak.aanvraagOp },
    ...naAanbieden<Stap>(
      zaak.aanbiedingen.map(({ op, toetsen, toets }) => ({
        op,
        daarna: [
          { stap: toetsen ? 'toetsen' : 'vaststellen', sinds: op },
          ...(toets?.goedgekeurd ? [{ stap: 'vaststellen', sinds: toets.op } as const] : []),
        ],
        teruggestuurdOp: toets && !toets.goedgekeurd ? toets.op : null,
      })),
      'voorbereiden',
    ),
    // Digitaal is het besluit meteen bekend: dan duurde versturen nul dagen, en staat het er niet bij.
    ...(zaak.bekendOp > zaak.vastgesteldOp ? [{ stap: 'versturen', sinds: zaak.vastgesteldOp } as const] : []),
  ];
  const metWachten = metStukken<Stap>(verloop, zaak.stukken, { voorbereiden: 'voorbereiden', stukken: 'stukken' });
  return {
    klaarOp: zaak.bekendOp,
    dagen: dagenPerStap(metWissels(metWachten, zaak.wissels, 'toewijzen'), zaak.bekendOp),
  };
}

/** Van de bekendmaking tot de aanbieder de toewijzing goedkeurde, ook als hij haar eerst afkeurde. */
export const trajectAntwoord = (bekendOp: Kalenderdatum, goedgekeurdOp: Kalenderdatum): Traject<Stap> => ({
  klaarOp: goedgekeurdOp,
  dagen: new Map([['antwoord', Math.max(0, dagenTussen(bekendOp, goedgekeurdOp))]]),
});
