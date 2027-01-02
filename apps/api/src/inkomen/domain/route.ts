import { jaar, type Kalenderdatum, plusMaanden } from '../../kalender/domain/kalenderdatum.js';
import { leeftijdOp, verjaardag } from '../../kalender/domain/leeftijd.js';

// R-062 Wie in deze route past (docs/context/inkomen/regels.md).
// - Alleen een alleenstaande vanaf 21 jaar tot de pensioenleeftijd, zonder iemand met wie hij de kosten deelt: eigen productregel [P] (IB2). Zo
//   geldt er één norm.
// - B-073 art. 3, 4, 11 lid 4 en 43 lid 2 [F]: echtgenoten en wie een gezamenlijke huishouding voert, hebben samen recht en vragen samen aan.
// - B-106, B-101 en B-102 [F]: de pensioenleeftijd is 67 jaar in 2026 en 2027, en 67 jaar en drie maanden in 2028.
// - Wil het kantoor van de advocaat zelf betaald worden, dan gaat de aanvraag buiten het systeem om (V-I12): betalen gaat hier alleen aan de inwoner [P].
// - Past iemand niet, of is er twijfel, dan wijst het systeem niet af: een medewerker behandelt de aanvraag, en de termijn loopt door.

/** Met wie iemand woont, zoals het formulier het vraagt. Over een ander vraagt het niets (V-I16). */
export const LEEFVORMEN = ['alleen', 'met partner', 'met kind', 'met anderen'] as const;
export type Leefvorm = (typeof LEEFVORMEN)[number];

export const REDENEN_BUITEN_DE_ROUTE = [
  'niet alleenstaand',
  'jonger dan 21',
  'pensioenleeftijd',
  'leeftijd niet te bepalen',
  'kantoor vraagt betaling',
] as const;
export type RedenBuitenDeRoute = (typeof REDENEN_BUITEN_DE_ROUTE)[number];

export interface Aanvrager {
  /** Null als een brief het niet zegt (R-097): dan is er nog geen reden. */
  readonly leefvorm: Leefvorm | null;
  /** Uit de BRP; null als die er niet staat. */
  readonly geboortedatum: Kalenderdatum | null;
  /** Het kantoor van de advocaat wil het geld zelf krijgen. */
  readonly kantoorWilBetaling?: boolean | undefined;
}

const JONGSTE = 21;

/** Per kalenderjaar de pensioenleeftijd. Een jaar dat hier niet staat, is twijfel. */
const PENSIOENLEEFTIJD: Readonly<Record<number, { readonly jaren: number; readonly maanden: number }>> = {
  2026: { jaren: 67, maanden: 0 },
  2027: { jaren: 67, maanden: 0 },
  2028: { jaren: 67, maanden: 3 },
};

/** Waarom iemand niet in de route past; leeg als hij past. Alle redenen, zodat de medewerker ze in één keer ziet. */
export function buitenDeRoute(aanvrager: Aanvrager, aangevraagdOp: Kalenderdatum): readonly RedenBuitenDeRoute[] {
  const leeftijd = leeftijdsreden(aanvrager.geboortedatum, aangevraagdOp);
  return [
    ...(aanvrager.leefvorm === 'alleen' || aanvrager.leefvorm === null ? [] : (['niet alleenstaand'] as const)),
    ...(leeftijd === null ? [] : [leeftijd]),
    ...(aanvrager.kantoorWilBetaling === true ? (['kantoor vraagt betaling'] as const) : []),
  ];
}

/**
 * De redenen zoals ze nu zijn. Klopte de leefvorm van het formulier niet, dan telt wat de consulent vastlegde; over de leeftijd verandert er niets na de dag
 * van aanvraag.
 */
export function buitenDeRouteNu(
  bijDeAanvraag: readonly RedenBuitenDeRoute[],
  leefvorm: Leefvorm | null,
): readonly RedenBuitenDeRoute[] {
  if (leefvorm === null) return bijDeAanvraag;
  return [
    ...(leefvorm === 'alleen' ? [] : (['niet alleenstaand'] as const)),
    ...bijDeAanvraag.filter((reden) => reden !== 'niet alleenstaand'),
  ];
}

function leeftijdsreden(geboortedatum: Kalenderdatum | null, dag: Kalenderdatum): RedenBuitenDeRoute | null {
  const pensioen = PENSIOENLEEFTIJD[jaar(dag)];
  if (geboortedatum === null || pensioen === undefined) return 'leeftijd niet te bepalen';
  if (leeftijdOp(geboortedatum, dag) < JONGSTE) return 'jonger dan 21';
  return plusMaanden(verjaardag(geboortedatum, pensioen.jaren), pensioen.maanden) <= dag ? 'pensioenleeftijd' : null;
}
