import { type Kalenderdatum, plusDagen, plusMaanden } from '../../kalender/domain/kalenderdatum.js';
import { type Centen, centen, minderMaarNietOnderNul } from './centen.js';
import { eersteDagVanDeMaand } from './parameters.js';

// R-065 De draagkracht staat één keer per periode vast, en elke aanvraag in die periode verbruikt er een deel van
// (docs/context/inkomen/regels.md; ADR-0048, aanvulling 2026-12-26).
// - B-073 art. 35 lid 1 [F]: het college bepaalt begin en duur van de periode.
// - B-098 art. 8 [F]: een voorbeeld van een gemeente die de draagkracht één keer per periode aftrekt.
// - Begin op de eerste dag van de maand van aanvraag, en geen nieuwe periode zolang er een loopt: eigen productregel [P] (U4).
// - Een periode hoort bij de aanvrager en de partner samen (R-099; ADR-0056, optie 4A): hetzelfde inkomen telt nooit twee keer, wie van de twee ook aanvraagt.
//   Heeft een van beiden een periode alleen of met een ander, dan rekent het systeem niet [P] ([Q] J23).
// - Binnen een periode gaat de draagkracht op verzoek omlaag en nooit omhoog [P] (J6).

export interface Draagkrachtperiode {
  readonly begin: Kalenderdatum;
  /** De laatste dag van de periode. */
  readonly einde: Kalenderdatum;
}

/** De periode die een aanvraag van deze dag opent. */
export function nieuwePeriode(aangevraagdOp: Kalenderdatum, maanden: number): Draagkrachtperiode {
  const begin = eersteDagVanDeMaand(aangevraagdOp);
  return { begin, einde: plusDagen(plusMaanden(begin, maanden), -1) };
}

/** Wat een eerder besluit van de draagkracht verbruikte. De herkomst is vrije tekst over een inwoner: nooit loggen. */
export interface Draagkrachtverbruik {
  /** Null voor wat vernietigde dossiers samen verbruikten: daarvan is alleen het bedrag over (R-073). */
  readonly aanvraag: string | null;
  readonly bedrag: Centen;
  /** Null voor de kosten van de aanvraag zelf; anders waar uit blijkt dat het aan andere bijzondere kosten opging. */
  readonly herkomst: string | null;
}

/** Een periode met de laatste vaststelling en alles wat er al van is verbruikt. */
export interface VastgesteldePeriode extends Draagkrachtperiode {
  /** Het volgnummer van de laatste vaststelling. */
  readonly vaststelling: number;
  readonly bedrag: Centen;
  readonly verbruik: readonly Draagkrachtverbruik[];
}

/** Een bewaarde periode met van wie ze is: de aanvrager, of die en de partner samen. */
export interface PeriodeVanPersonen extends VastgesteldePeriode {
  readonly personen: readonly string[];
}

/** De perioden van precies deze mensen samen, en die waarin maar een deel van hen staat of ook een ander. */
export function verdeelPerioden(
  perioden: readonly PeriodeVanPersonen[],
  personen: readonly string[],
): { readonly eigen: readonly PeriodeVanPersonen[]; readonly andere: readonly PeriodeVanPersonen[] } {
  const isEigen = (p: PeriodeVanPersonen) =>
    p.personen.length === personen.length && p.personen.every((persoon) => personen.includes(persoon));
  return { eigen: perioden.filter(isEigen), andere: perioden.filter((p) => !isEigen(p)) };
}

/** De draagkracht van een lopende periode zoals een berekening haar gebruikte. */
export interface LopendeDraagkracht extends Draagkrachtperiode {
  readonly vaststelling: number;
  readonly bedrag: Centen;
  readonly verbruikt: Centen;
}

/**
 * De periode die voor deze aanvraag telt, of null: dan opent ze `nieuw`. Ook een periode die pas na de dag van aanvraag begint telt, als `nieuw` haar zou
 * overlappen: over een latere aanvraag is dan eerder besloten, en dezelfde maanden tellen nooit twee keer [P].
 */
export function lopendePeriode<P extends Draagkrachtperiode>(
  perioden: readonly P[],
  nieuw: Draagkrachtperiode,
): P | null {
  const [eerste] = perioden
    .filter((p) => p.begin <= nieuw.einde && nieuw.begin <= p.einde)
    .sort((a, b) => (a.begin < b.begin ? -1 : 1));
  return eerste ?? null;
}

/**
 * De periode van precies deze mensen die voor de aanvraag telt, of `andere` als een van hen in die tijd al een periode alleen of met een ander heeft (R-099).
 * Geteld vanaf de maand van aanvraag tot het einde van de periode die echt telt: wat pas daarna begint, raakt deze aanvraag niet.
 */
export function kiesPeriode<P extends Draagkrachtperiode>(
  { eigen, andere }: { readonly eigen: readonly P[]; readonly andere: readonly Draagkrachtperiode[] },
  nieuw: Draagkrachtperiode,
): P | null | 'andere' {
  const gevonden = lopendePeriode(eigen, nieuw);
  const einde = gevonden?.einde ?? nieuw.einde;
  return lopendePeriode(andere, { begin: nieuw.begin, einde }) === null ? gevonden : 'andere';
}

export const lopendeDraagkracht = ({ begin, einde, vaststelling, bedrag, verbruik }: VastgesteldePeriode) =>
  ({ begin, einde, vaststelling, bedrag, verbruikt: som(verbruik.map((v) => v.bedrag)) }) satisfies LopendeDraagkracht;

export const isZelfdeLopende = (a: LopendeDraagkracht | null, b: LopendeDraagkracht | null): boolean =>
  a?.begin === b?.begin && a?.vaststelling === b?.vaststelling && a?.verbruikt === b?.verbruikt;

/** Is er een periode, dan telt wat daar is vastgesteld; op verzoek minder, als `berekend` lager is. Nooit meer. */
export const geldendeDraagkracht = (berekend: Centen, lopend: LopendeDraagkracht | null, opVerzoek: boolean): Centen =>
  lopend === null || (opVerzoek && berekend < lopend.bedrag) ? berekend : lopend.bedrag;

/** Wat er van de draagkracht over is na het verbruik door eerdere besluiten en andere bijzondere kosten; nooit minder dan nul. */
export function nogOver(draagkracht: Centen, verbruik: readonly Centen[]): Centen {
  return minderMaarNietOnderNul(draagkracht, som(verbruik));
}

const som = (bedragen: readonly Centen[]): Centen => centen(bedragen.reduce((totaal, bedrag) => totaal + bedrag, 0));
