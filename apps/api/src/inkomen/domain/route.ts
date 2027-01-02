import { jaar, type Kalenderdatum, plusMaanden } from '../../kalender/domain/kalenderdatum.js';
import { leeftijdOp, verjaardag } from '../../kalender/domain/leeftijd.js';

// R-062 Wie in deze route past (docs/context/inkomen/regels.md).
// - Een alleenstaande vanaf 21 jaar tot de pensioenleeftijd, zonder iemand met wie die de kosten deelt: eigen productregel [P] (IB2).
// - Of een stel zonder kinderen of anderen in huis, met de partner bij de aanvraag en beiden in die leeftijd [P] (R-098; ADR-0056). Zo geldt er altijd één norm.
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
  'partner jonger dan 21',
  'partner pensioenleeftijd',
  'leeftijd partner niet te bepalen',
  'zaak tussen partners',
  'eerst een gesprek',
  'andere draagkrachtperiode',
  'leefvorm past niet bij partner',
  'partner stemt niet in',
] as const;
export type RedenBuitenDeRoute = (typeof REDENEN_BUITEN_DE_ROUTE)[number];

/** Waarom er bij een inwoner met een partner geen partner bij de aanvraag staat. Over die partner is dan niets vastgelegd (R-098). */
export const PARTNERBELETTEN = ['zaak tussen partners', 'eerst een gesprek'] as const satisfies RedenBuitenDeRoute[];
export type Partnerbelet = (typeof PARTNERBELETTEN)[number];

export interface Aanvrager {
  /** Null als een brief het niet zegt (R-097): dan is er nog geen reden. */
  readonly leefvorm: Leefvorm | null;
  /** Uit de BRP; null als die er niet staat. */
  readonly geboortedatum: Kalenderdatum | null;
  /** Het kantoor van de advocaat wil het geld zelf krijgen. */
  readonly kantoorWilBetaling?: boolean | undefined;
  /** De partner bij de aanvraag, of waarom die er niet bij staat; undefined als er niemand is opgegeven. */
  readonly partner?: { readonly geboortedatum: Kalenderdatum | null } | Partnerbelet | undefined;
  /** Een van beiden heeft een lopende draagkrachtperiode alleen of met een ander (R-099). */
  readonly andereDraagkrachtperiode?: boolean | undefined;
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
  const { leefvorm, partner } = aanvrager;
  const leeftijd = leeftijdsreden(aanvrager.geboortedatum, aangevraagdOp);
  const metPartner = typeof partner === 'object';
  const leeftijdPartner = metPartner ? leeftijdsreden(partner.geboortedatum, aangevraagdOp) : null;
  return [
    ...leefvormreden(leefvorm, metPartner, typeof partner === 'string' ? [partner] : []),
    ...(leeftijd === null ? [] : [leeftijd]),
    ...(leeftijdPartner === null ? [] : [VAN_DE_PARTNER[leeftijdPartner]]),
    ...(aanvrager.andereDraagkrachtperiode === true ? (['andere draagkrachtperiode'] as const) : []),
    ...(aanvrager.kantoorWilBetaling === true ? (['kantoor vraagt betaling'] as const) : []),
  ];
}

/** De partner zoals die nu bij de aanvraag staat. */
export interface Partnerstand {
  /** Het laatste antwoord op de vraag om toestemming; null zolang er geen is. */
  readonly toestemming: 'ja' | 'nee' | null;
}

/**
 * De redenen zoals ze nu zijn. Klopte de leefvorm van het formulier niet, dan telt wat de consulent vastlegde; over de leeftijd verandert er niets na de dag
 * van aanvraag. Zonder toestemming van de partner behandelt een medewerker de aanvraag (R-098; B-073 art. 43 lid 3 [F]).
 */
export function buitenDeRouteNu(
  bijDeAanvraag: readonly RedenBuitenDeRoute[],
  leefvorm: Leefvorm | null,
  partner: Partnerstand | null,
): readonly RedenBuitenDeRoute[] {
  const stemtNietIn = partner?.toestemming === 'nee' ? (['partner stemt niet in'] as const) : [];
  if (leefvorm === null) return [...bijDeAanvraag, ...stemtNietIn];
  const isLeefvormreden = (r: RedenBuitenDeRoute) => r === 'niet alleenstaand' || isPartnerbelet(r);
  return [
    ...leefvormreden(leefvorm, partner !== null, bijDeAanvraag.filter(isPartnerbelet)),
    ...bijDeAanvraag.filter((reden) => !isLeefvormreden(reden)),
    ...stemtNietIn,
  ];
}

const isPartnerbelet = (reden: RedenBuitenDeRoute): reden is Partnerbelet =>
  PARTNERBELETTEN.some((belet) => belet === reden);

/** De redenen die van de leefvorm afhangen. Wie samenwoont, past alleen met de partner bij de aanvraag. */
function leefvormreden(
  leefvorm: Leefvorm | null,
  metPartner: boolean,
  beletten: readonly Partnerbelet[],
): readonly RedenBuitenDeRoute[] {
  if (leefvorm === null) return [];
  if (metPartner) return leefvorm === 'met partner' ? [] : ['leefvorm past niet bij partner'];
  if (leefvorm === 'alleen') return [];
  return leefvorm === 'met partner' && beletten.length > 0 ? beletten : ['niet alleenstaand'];
}

const VAN_DE_PARTNER = {
  'jonger dan 21': 'partner jonger dan 21',
  pensioenleeftijd: 'partner pensioenleeftijd',
  'leeftijd niet te bepalen': 'leeftijd partner niet te bepalen',
} as const satisfies Partial<Record<RedenBuitenDeRoute, RedenBuitenDeRoute>>;

function leeftijdsreden(geboortedatum: Kalenderdatum | null, dag: Kalenderdatum): keyof typeof VAN_DE_PARTNER | null {
  const pensioen = PENSIOENLEEFTIJD[jaar(dag)];
  if (geboortedatum === null || pensioen === undefined) return 'leeftijd niet te bepalen';
  if (leeftijdOp(geboortedatum, dag) < JONGSTE) return 'jonger dan 21';
  return plusMaanden(verjaardag(geboortedatum, pensioen.jaren), pensioen.maanden) <= dag ? 'pensioenleeftijd' : null;
}
