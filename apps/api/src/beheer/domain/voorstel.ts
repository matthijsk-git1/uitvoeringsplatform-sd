import {
  blijftGelijk,
  type Controle,
  type Controlerij,
  geplandeControles,
  laatsteNummer,
  metVastlegging,
  staatAan,
  wordtLosser,
} from '../../controle/domain/controle.js';
import { beleidsfout, type Beleidswens, laatsteBeleidsnummer } from '../../inkomen/domain/beleid.js';
import type { Parameterrij } from '../../inkomen/domain/parameters.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Beheerfout } from './beheer.js';
import type { AangebodenBesluiten } from './controle-wijzigen.js';

// R-079 Een tweede persoon keurt goed dat een controle uitgaat (docs/context/wmo-melding/regels.md; ADR-0052, aanvulling 2026-12-29, deel 4; akkoord van
// Matthijs op 2026-12-29). Eigen productregel [P]. Een voorstel verandert nooit: wat ermee gebeurde, is een eigen vastlegging. Vandaag komt binnen als
// parameter.
//
// R-080 Het beleid voor bijzondere bijstand gaat langs dezelfde weg: een voorstel gaat over één controle, of over het beleid (`beleid.ts` van inkomen).

/** `uitzetten` vanaf een dag, of een dag `intrekken` waarop de controle weer aan zou gaan. */
export const SOORTEN_VOORSTEL = ['uitzetten', 'intrekken'] as const;
export type SoortVoorstel = (typeof SOORTEN_VOORSTEL)[number];

export const UITKOMSTEN_VOORSTEL = ['goedgekeurd', 'afgewezen', 'ingetrokken'] as const;
export type UitkomstVoorstel = (typeof UITKOMSTEN_VOORSTEL)[number];

/** De reden van een voorstel en van een afwijzing is 1 tot 1000 tekens. */
export const REDEN_MAX = 1000;

export interface Voorstelwens {
  readonly controle: Controle;
  readonly soort: SoortVoorstel;
  readonly ingangsdag: Kalenderdatum;
}

/** Waar een voorstel over gaat; per onderwerp is er hoogstens één open. */
export type Onderwerp = Controle | 'beleid';

interface Voorstelgegevens {
  readonly nummer: number;
  readonly waarom: string;
  /** Het nummer van de laatste vastlegging over dit onderwerp die de beheerder zag. Is er een nieuwere, dan klopt het voorstel niet meer. */
  readonly versie: number;
  /** Het interne ID van wie het voorstel deed. */
  readonly door: string;
  readonly afhandeling: UitkomstVoorstel | null;
}

export interface Controlevoorstel extends Voorstelwens, Voorstelgegevens {}

export interface Beleidsvoorstel extends Voorstelgegevens {
  readonly soort: 'beleid';
  readonly ingangsdag: Kalenderdatum;
  readonly beleid: Beleidswens;
}

export type Voorstel = Controlevoorstel | Beleidsvoorstel;

export const onderwerpVan = (v: Voorstel): Onderwerp => (v.soort === 'beleid' ? 'beleid' : v.controle);

/** Alles wat er is vastgelegd over waar een voorstel over kan gaan. */
export interface Vastgelegd {
  readonly controles: readonly Controlerij[];
  readonly parameters: readonly Parameterrij[];
}

/** Het nummer van de laatste vastlegging over dit onderwerp. */
export const standVan = ({ controles, parameters }: Vastgelegd, onderwerp: Onderwerp): number =>
  onderwerp === 'beleid' ? laatsteBeleidsnummer(parameters) : laatsteNummer(controles, onderwerp);

/** `verlopen` en `achterhaald` legt niemand vast: ze volgen uit de dag en de controle. */
export type Voorstelstatus = 'open' | UitkomstVoorstel | 'verlopen' | 'achterhaald';

/** Zonder spaties aan het begin en het eind; null als er niets of te veel staat. */
export function toetsReden(waarde: string): string | null {
  const reden = waarde.trim();
  return reden.length === 0 || reden.length > REDEN_MAX ? null : reden;
}

const alsVastlegging = ({ controle, soort, ingangsdag }: Voorstelwens): Omit<Controlerij, 'volgnummer'> => ({
  controle,
  geldtVan: ingangsdag,
  aan: soort === 'uitzetten' ? false : null,
});

/** Een dag die al is ingegaan, is niet meer in te trekken; uitzetten en nieuw beleid kan nog op de dag zelf. */
const isVoorbij = ({ soort, ingangsdag }: Pick<Voorstel, 'soort' | 'ingangsdag'>, vandaag: Kalenderdatum): boolean =>
  soort === 'intrekken' ? ingangsdag <= vandaag : ingangsdag < vandaag;

/** `stand` is het nummer van de laatste vastlegging over het onderwerp van dit voorstel. */
export function voorstelstatus(voorstel: Voorstel, stand: number, vandaag: Kalenderdatum): Voorstelstatus {
  if (voorstel.afhandeling !== null) return voorstel.afhandeling;
  if (isVoorbij(voorstel, vandaag)) return 'verlopen';
  return stand === voorstel.versie ? 'open' : 'achterhaald';
}

/** Of deze wijziging kan, en of ze goedkeuring vraagt (GC-278). */
export function vraagtGoedkeuring(
  rijen: readonly Controlerij[],
  wens: Voorstelwens,
  vandaag: Kalenderdatum,
): Beheerfout | null {
  const { controle, soort, ingangsdag } = wens;
  if (soort === 'uitzetten' && isVoorbij(wens, vandaag)) return 'dag in het verleden';
  if (soort === 'intrekken' && !geplandeControles(rijen, controle, vandaag).some((g) => g.ingangsdag === ingangsdag)) {
    return 'geen geplande wijziging';
  }
  const na = metVastlegging(rijen, alsVastlegging(wens));
  if (blijftGelijk(rijen, na, controle, vandaag)) return 'niets veranderd';
  return wordtLosser(rijen, na, controle, vandaag) ? null : 'geen goedkeuring nodig';
}

function magNogEen(laatste: Voorstel | null, stand: number, gezien: number, vandaag: Kalenderdatum): Beheerfout | null {
  if (laatste !== null && voorstelstatus(laatste, stand, vandaag) === 'open') return 'al een voorstel';
  return gezien === stand ? null : 'intussen gewijzigd';
}
const redenfout = (waarom: string): Beheerfout | null => (toetsReden(waarom) === null ? 'reden ongeldig' : null);

/** `laatste` is het laatste voorstel over deze controle; `gezien` de laatste vastlegging op het scherm van de beheerder. */
export function magVoorstellen(
  rijen: readonly Controlerij[],
  laatste: Voorstel | null,
  wens: Voorstelwens,
  waarom: string,
  gezien: number,
  vandaag: Kalenderdatum,
): Beheerfout | null {
  return (
    magNogEen(laatste, laatsteNummer(rijen, wens.controle), gezien, vandaag) ??
    vraagtGoedkeuring(rijen, wens, vandaag) ??
    redenfout(waarom)
  );
}

/** Hetzelfde voor het hele beleid (R-080): elke wijziging vraagt goedkeuring. */
export const magBeleidVoorstellen = (
  rijen: readonly Parameterrij[],
  laatste: Voorstel | null,
  wens: Beleidswens,
  waarom: string,
  gezien: number,
  vandaag: Kalenderdatum,
): Beheerfout | null =>
  magNogEen(laatste, laatsteBeleidsnummer(rijen), gezien, vandaag) ??
  beleidsfout(rijen, wens, vandaag) ??
  redenfout(waarom);

const NIET_MEER_OPEN = {
  goedgekeurd: 'al afgehandeld',
  afgewezen: 'al afgehandeld',
  ingetrokken: 'al afgehandeld',
  verlopen: 'voorstel verlopen',
  achterhaald: 'intussen gewijzigd',
} as const satisfies Readonly<Record<Exclude<Voorstelstatus, 'open'>, Beheerfout>>;

/** Elke beheerder trekt een open voorstel in, ook dat van een collega. */
export function magIntrekken(voorstel: Voorstel, stand: number, vandaag: Kalenderdatum): Beheerfout | null {
  const status = voorstelstatus(voorstel, stand, vandaag);
  return status === 'open' ? null : NIET_MEER_OPEN[status];
}

/** Goedkeuren doet nooit wie het voorstel deed, ook niet met de rol `goedkeurder` erbij. */
export const magGoedkeuren = (
  voorstel: Voorstel,
  stand: number,
  wie: string,
  vandaag: Kalenderdatum,
): Beheerfout | null => magIntrekken(voorstel, stand, vandaag) ?? (voorstel.door === wie ? 'eigen voorstel' : null);

/**
 * Of het beleid in een open voorstel nog kan (R-080). Een nieuw landelijk drempelbedrag telt niet als een wijziging van het beleid, maar het eigen bedrag ligt er
 * dan misschien boven, en dan zou niemand meer kunnen rekenen (R-066 van inkomen). Afwijzen en intrekken kan dan nog wel.
 */
export const inhoudsfout = (
  voorstel: Voorstel,
  { parameters }: Vastgelegd,
  vandaag: Kalenderdatum,
): Beheerfout | null => (voorstel.soort === 'beleid' ? beleidsfout(parameters, voorstel.beleid, vandaag) : null);

export const magAfwijzen = (
  voorstel: Voorstel,
  stand: number,
  wie: string,
  reden: string,
  vandaag: Kalenderdatum,
): Beheerfout | null => magGoedkeuren(voorstel, stand, wie, vandaag) ?? redenfout(reden);

/** Hoe een geplande stand weggaat: `direct` door de beheerder, met een `voorstel`, of null als er niets te halen valt. */
export function hoeIntrekken(
  rijen: readonly Controlerij[],
  controle: Controle,
  ingangsdag: Kalenderdatum,
  vandaag: Kalenderdatum,
): 'direct' | 'voorstel' | null {
  const uitkomst = vraagtGoedkeuring(rijen, { controle, soort: 'intrekken', ingangsdag }, vandaag);
  if (uitkomst === null) return 'voorstel';
  return uitkomst === 'geen goedkeuring nodig' ? 'direct' : null;
}

/** Een geplande "uit" intrekken doet de beheerder zelf; de rest vraagt goedkeuring of verandert niets. */
export function magDirectIntrekken(
  rijen: readonly Controlerij[],
  controle: Controle,
  gezien: number,
  ingangsdag: Kalenderdatum,
  vandaag: Kalenderdatum,
): Beheerfout | null {
  if (gezien !== laatsteNummer(rijen, controle)) return 'intussen gewijzigd';
  const uitkomst = vraagtGoedkeuring(rijen, { controle, soort: 'intrekken', ingangsdag }, vandaag);
  if (uitkomst === null) return 'goedkeuring nodig';
  return uitkomst === 'geen goedkeuring nodig' ? null : uitkomst;
}

export interface Voorstelgevolgen {
  /** Hoeveel aangeboden besluiten er hoogstens vervallen (R-028 van wmo-aanvraag). Alleen de toets uitzetten doet dat. */
  readonly vervalt: number;
  /** Of één persoon dan een besluit van de Wmo in zijn eentje voorbereidt en vaststelt (R-029 en R-030 van wmo-aanvraag). Dat mag [P]. */
  readonly eenPersoon: boolean;
  /** De eerste dag waarop de controle weer aan staat, of null als die er niet is. */
  readonly weerAan: Kalenderdatum | null;
}

const VIER_OGEN: readonly Controle[] = ['toets', 'andere-vaststeller'];

/** Wat er gebeurt als dit voorstel doorgaat, met de stand van nu. */
export function voorstelgevolgen(
  rijen: readonly Controlerij[],
  wens: Voorstelwens,
  aangeboden: readonly AangebodenBesluiten[],
): Voorstelgevolgen {
  const { controle, soort, ingangsdag } = wens;
  const na = metVastlegging(rijen, alsVastlegging(wens));
  const weerAan = geplandeControles(na, controle, ingangsdag).find((g) => g.aan)?.ingangsdag ?? null;
  const dagen = [
    ingangsdag,
    ...VIER_OGEN.flatMap((c) => geplandeControles(na, c, ingangsdag).map((g) => g.ingangsdag)),
  ].filter((d) => weerAan === null || d < weerAan);
  return {
    vervalt:
      controle === 'toets' && soort === 'uitzetten'
        ? aangeboden.filter((a) => a.metToets).reduce((som, { aantal }) => som + aantal, 0)
        : 0,
    eenPersoon: VIER_OGEN.includes(controle) && dagen.some((d) => VIER_OGEN.every((c) => !staatAan(na, c, d))),
    weerAan,
  };
}
