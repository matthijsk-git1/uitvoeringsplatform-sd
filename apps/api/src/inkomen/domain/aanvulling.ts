import { type Kalenderdatum, dagenTussen, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import { bepaalBeslistermijn, type Beslistermijn } from './beslistermijn.js';
import type { Aanvulstuk, Inkomensdocumentsoort } from './document.js';

// R-061 en R-063 Om aanvulling vragen (docs/context/inkomen/regels.md).
// - B-007 art. 4:5 lid 1 [F]: de inwoner krijgt een termijn om de aanvraag aan te vullen. Art. 4:15 lid 1 onder a [F]: de beslistermijn staat stil
//   vanaf de dag na de vraag, tot de dag waarop de aanvraag is aangevuld of de termijn ongebruikt voorbij is.
// - B-105 r.o. 3.3 [F]: wat erbij komt, is het aantal dagen van de vraag tot de aanvulling (22 dagen van 25 november tot 17 december).
// - Eén keer per aanvraag [P]. De aanvraag is aangevuld op de dag waarop het laatste gevraagde stuk binnenkwam, ook als de consulent het pas later
//   bekijkt [P]: zo wordt de termijn nooit te lang.

export interface Aanvulverzoek {
  readonly stukken: readonly Aanvulstuk[];
  readonly gevraagdOp: Kalenderdatum;
  /** ISO-tijdstip: een stuk van eerder op dezelfde dag was niet genoeg. */
  readonly tijdstip: string;
  /** De laatste dag om aan te vullen. */
  readonly uiterlijk: Kalenderdatum;
}

export interface OntvangenStuk {
  readonly soort: Inkomensdocumentsoort;
  readonly ontvangenOp: Kalenderdatum;
  /** ISO-tijdstip. */
  readonly vastgelegdOp: string;
}

export interface Aanvulling {
  readonly verzoek: Aanvulverzoek;
  /** Alles wat bij de aanvraag binnenkwam, ook van vóór de vraag en van een andere soort. */
  readonly ontvangen: readonly OntvangenStuk[];
}

export type Aanvulstand = 'wacht' | 'compleet' | 'termijn verstreken';

export interface StandVanDeAanvulling {
  readonly stand: Aanvulstand;
  readonly stukken: readonly { readonly soort: Aanvulstuk; readonly ontvangenOp: Kalenderdatum | null }[];
  /** De dag waarop de beslistermijn weer ging lopen; null zolang ze stilstaat. */
  readonly einde: Kalenderdatum | null;
  /** Hoeveel dagen ze stilstond, tot en met vandaag. */
  readonly dagen: number;
}

/** [P] Hoogstens acht weken: tegen een tikfout in het jaar. */
const MAX_WEKEN = 8;

export type Aanvulfout =
  'geen stuk gekozen' | 'stuk dubbel' | 'uiterste dag niet na vandaag' | 'uiterste dag te ver weg';

export function aanvulfout(
  { stukken, uiterlijk }: Pick<Aanvulverzoek, 'stukken' | 'uiterlijk'>,
  vandaag: Kalenderdatum,
): Aanvulfout | null {
  if (stukken.length === 0) return 'geen stuk gekozen';
  if (new Set(stukken).size !== stukken.length) return 'stuk dubbel';
  if (uiterlijk <= vandaag) return 'uiterste dag niet na vandaag';
  return uiterlijk > plusDagen(vandaag, 7 * MAX_WEKEN) ? 'uiterste dag te ver weg' : null;
}

const vroegste = (dagen: readonly Kalenderdatum[]): Kalenderdatum | null =>
  dagen.reduce<Kalenderdatum | null>((a, b) => (a === null || b < a ? b : a), null);

/**
 * Tot wanneer de beslistermijn stilstond en hoeveel dagen, als je weet wanneer het laatste stuk er was. De signaalgrens telt hiermee zonder de stukken zelf
 * te kennen (R-077 van wmo-melding).
 */
export function stilstandVan(
  { gevraagdOp, uiterlijk }: Pick<Aanvulverzoek, 'gevraagdOp' | 'uiterlijk'>,
  /** De dag waarop alles er was; null als er nog iets ontbreekt. */
  aangevuldOp: Kalenderdatum | null,
  vandaag: Kalenderdatum,
): Pick<StandVanDeAanvulling, 'einde' | 'dagen'> {
  const einde = aangevuldOp !== null && aangevuldOp <= uiterlijk ? aangevuldOp : vandaag > uiterlijk ? uiterlijk : null;
  return { einde, dagen: dagenTussen(gevraagdOp, einde ?? vandaag) };
}

export function standVanDeAanvulling({ verzoek, ontvangen }: Aanvulling, vandaag: Kalenderdatum): StandVanDeAanvulling {
  const { gevraagdOp, uiterlijk } = verzoek;
  const erna = ontvangen.filter((o) => o.vastgelegdOp >= verzoek.tijdstip && o.ontvangenOp <= vandaag);
  const stukken = verzoek.stukken.map((soort) => ({
    soort,
    ontvangenOp: vroegste(erna.filter((o) => o.soort === soort).map((o) => o.ontvangenOp)),
  }));
  const dagen = stukken.flatMap((s) => s.ontvangenOp ?? []);
  const compleet = dagen.length === stukken.length;
  const laatste = dagen.reduce((a, b) => (b > a ? b : a), gevraagdOp);
  return {
    stand: compleet ? 'compleet' : vandaag > uiterlijk ? 'termijn verstreken' : 'wacht',
    stukken,
    ...stilstandVan(verzoek, compleet ? laatste : null, vandaag),
  };
}

/** Waarom de gemeente kan besluiten de aanvraag niet te behandelen, en tot en met wanneer. */
export interface NietBehandelen {
  /** De stukken waar ze om vroeg en die er niet zijn, zonder het besluit van de Raad. */
  readonly stukken: readonly Aanvulstuk[];
  readonly gevraagdOp: Kalenderdatum;
  /** De laatste dag om aan te vullen. */
  readonly uiterlijk: Kalenderdatum;
  /** De laatste dag om zo'n besluit bekend te maken. */
  readonly bekendTotEnMet: Kalenderdatum;
}

const WEKEN_OM_NIET_TE_BEHANDELEN = 4;

/**
 * Of de gemeente op deze dag kan besluiten de aanvraag niet te behandelen; null als dat niet kan.
 * - B-007 art. 4:5 lid 1 onder c [F]: er zijn te weinig gegevens, en de inwoner kreeg een termijn om aan te vullen. Lid 4 [F]: het besluit is bekend binnen
 *   vier weken na die termijn. Daarna beslist de gemeente op de aanvraag zelf [P].
 * - Nooit omdat het besluit van de Raad er niet is: dan heeft de Raad misschien nog niet beslist [P] (V-I25).
 * - Kwam een stuk te laat maar is het er wel, dan telt het mee [P].
 */
export function nietBehandelenOp(aanvulling: Aanvulling | undefined, dag: Kalenderdatum): NietBehandelen | null {
  if (aanvulling === undefined) return null;
  const { gevraagdOp, uiterlijk } = aanvulling.verzoek;
  const bekendTotEnMet = plusDagen(uiterlijk, 7 * WEKEN_OM_NIET_TE_BEHANDELEN);
  if (dag <= uiterlijk || dag > bekendTotEnMet) return null;
  const stukken = standVanDeAanvulling(aanvulling, dag).stukken.flatMap(({ soort, ontvangenOp }) =>
    ontvangenOp === null && soort !== 'besluit van de Raad' ? [soort] : [],
  );
  return stukken.length === 0 ? null : { stukken, gevraagdOp, uiterlijk, bekendTotEnMet };
}

export type Beslissing = Pick<Beslistermijn, 'einddatum' | 'uitleg' | 'staatStil'>;

/** Tot wanneer de gemeente beslist, met de dagen waarop ze op stukken wachtte. */
export function beslissingOver(
  aangevraagdOp: Kalenderdatum,
  aanvulling: Aanvulling | undefined,
  vandaag: Kalenderdatum,
): Beslissing {
  const stand = aanvulling && standVanDeAanvulling(aanvulling, vandaag);
  const { einddatum, uitleg, staatStil } = bepaalBeslistermijn(
    aangevraagdOp,
    aanvulling && stand
      ? { gevraagdOp: aanvulling.verzoek.gevraagdOp, dagen: stand.dagen, voorbij: stand.einde !== null }
      : null,
  );
  return { einddatum, uitleg, staatStil };
}
