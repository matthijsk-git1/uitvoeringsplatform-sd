import type { Begin } from '../../doorlooptijd/domain/stap.js';
import { dagenPerStap, type Traject } from '../../doorlooptijd/domain/terugblik.js';
import { metWissels, naAanbieden } from '../../doorlooptijd/domain/verloop.js';
import { dagenTussen, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Inkomensstap } from './stap.js';

// R-085 Hoelang de stappen van een aanvraag bijzondere bijstand duurden (docs/context/inkomen/regels.md; ADR-0053), zoals R-086 van wmo-melding.

/** Een aanvraag met een toekenning of afwijzing die bekend is. Er staat niets in over de inwoner, een bedrag of een medewerker. */
export interface AfgerondeAanvraag {
  readonly ontvangenOp: Kalenderdatum;
  readonly eersteConsulentOp: Kalenderdatum | null;
  /** De vraag om stukken, en tot wanneer de termijn daarvoor stilstond (R-063). */
  readonly stukken: { readonly gevraagdOp: Kalenderdatum; readonly einde: Kalenderdatum } | null;
  /** Op volgorde van tijd. */
  readonly aanbiedingen: readonly { readonly op: Kalenderdatum; readonly teruggestuurdOp: Kalenderdatum | null }[];
  readonly vastgesteldOp: Kalenderdatum;
  readonly bekendOp: Kalenderdatum;
}

/** Van de ontvangst tot het besluit bekend was. */
export function trajectTotBesluit(zaak: AfgerondeAanvraag): Traject<Inkomensstap> {
  const verloop: Begin<Inkomensstap>[] = [
    { stap: 'voorbereiden', sinds: zaak.ontvangenOp },
    ...(zaak.stukken === null
      ? []
      : ([
          { stap: 'stukken', sinds: zaak.stukken.gevraagdOp },
          { stap: 'voorbereiden', sinds: zaak.stukken.einde },
        ] as const)),
    ...naAanbieden<Inkomensstap>(
      zaak.aanbiedingen.map((a) => ({ ...a, daarna: [{ stap: 'vaststellen', sinds: a.op }] })),
      'voorbereiden',
    ),
    ...(zaak.bekendOp > zaak.vastgesteldOp ? [{ stap: 'versturen', sinds: zaak.vastgesteldOp } as const] : []),
  ];
  const wissels = zaak.eersteConsulentOp === null ? [] : [{ op: zaak.eersteConsulentOp, metConsulent: true }];
  return { klaarOp: zaak.bekendOp, dagen: dagenPerStap(metWissels(verloop, wissels, 'toewijzen'), zaak.bekendOp) };
}

/** Van de bekendmaking tot de betaling was uitgevoerd, ook als die eerst werd geweigerd. */
export const trajectBetaling = (bekendOp: Kalenderdatum, uitgevoerdOp: Kalenderdatum): Traject<Inkomensstap> => ({
  klaarOp: uitgevoerdOp,
  dagen: new Map([['betalen', Math.max(0, dagenTussen(bekendOp, uitgevoerdOp))]]),
});
