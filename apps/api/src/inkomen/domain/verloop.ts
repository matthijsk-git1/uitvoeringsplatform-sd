import type { Begin } from '../../doorlooptijd/domain/stap.js';
import { dagenPerStap, type Traject } from '../../doorlooptijd/domain/terugblik.js';
import { metWissels, naAanbieden } from '../../doorlooptijd/domain/verloop.js';
import { dagenTussen, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Inkomensstap } from './stap.js';

// R-085 Hoelang de stappen van een aanvraag bijzondere bijstand duurden (docs/context/inkomen/regels.md; ADR-0053), zoals R-086 van wmo-melding.
// Eigen productregel [P], geen wettelijke eis.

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

/**
 * Legt het wachten op stukken over het voorbereiden. De consulent kan om stukken vragen na het terugsturen, en een besluit aanbieden terwijl de vraag nog
 * loopt. Een aangeboden besluit ligt bij de besluitvormer, ook als de vraag dan nog loopt: zo telt de stand van nu ook. `verloop` staat op volgorde van tijd.
 */
function metStukken(
  verloop: readonly Begin<Inkomensstap>[],
  stukken: AfgerondeAanvraag['stukken'],
): Begin<Inkomensstap>[] {
  if (stukken === null) return [...verloop];
  const { gevraagdOp, einde } = stukken;
  const dagen = [...new Set([...verloop.map((b) => b.sinds), gevraagdOp, einde])].sort();
  return dagen.map((sinds) => {
    const stap = verloop.findLast((b) => b.sinds <= sinds)?.stap ?? 'voorbereiden';
    const wacht = stap === 'voorbereiden' && gevraagdOp <= sinds && sinds < einde;
    return { stap: wacht ? 'stukken' : stap, sinds };
  });
}

/** Van de ontvangst tot het besluit bekend was. */
export function trajectTotBesluit(zaak: AfgerondeAanvraag): Traject<Inkomensstap> {
  const verloop: Begin<Inkomensstap>[] = [
    { stap: 'voorbereiden', sinds: zaak.ontvangenOp },
    ...naAanbieden<Inkomensstap>(
      zaak.aanbiedingen.map((a) => ({ ...a, daarna: [{ stap: 'vaststellen', sinds: a.op }] })),
      'voorbereiden',
    ),
    ...(zaak.bekendOp > zaak.vastgesteldOp ? [{ stap: 'versturen', sinds: zaak.vastgesteldOp } as const] : []),
  ];
  const wissels = zaak.eersteConsulentOp === null ? [] : [{ op: zaak.eersteConsulentOp, metConsulent: true }];
  const metAlles = metWissels(metStukken(verloop, zaak.stukken), wissels, 'toewijzen');
  return { klaarOp: zaak.bekendOp, dagen: dagenPerStap(metAlles, zaak.bekendOp) };
}

/** Van de bekendmaking tot de betaling was uitgevoerd, ook als die eerst werd geweigerd. */
export const trajectBetaling = (bekendOp: Kalenderdatum, uitgevoerdOp: Kalenderdatum): Traject<Inkomensstap> => ({
  klaarOp: uitgevoerdOp,
  dagen: new Map([['betalen', Math.max(0, dagenTussen(bekendOp, uitgevoerdOp))]]),
});
