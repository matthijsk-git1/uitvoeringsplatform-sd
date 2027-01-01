import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Doorsturing, SoortOntvanger } from '../../zaakeinde/domain/doorsturen.js';
import type { Sluitreden } from '../../zaakeinde/domain/sluiten.js';
import { type Bekendmakingskanaal, kanaalVoor } from './besluit.js';
import type { Gezagsuitkomst } from './bevoegdheid.js';
import type { Woonplaatsuitkomst } from './woonplaats.js';

// R-095 en R-096 Een aanvraag jeugdhulp doorsturen, en een Jeugdzaak sluiten zonder besluit (docs/context/jeugd/regels.md; ADR-0055).
// - B-024, Jeugdwet art. 2.3 lid 1 [F]: de gemeente waar het kind zijn woonplaats heeft, is verantwoordelijk. [P] Daarom gaat een aanvraag pas naar
//   een andere gemeente als de woonplaats zo is vastgelegd (R-047).
// - Wat er verder wordt vastgelegd, is voor elk domein gelijk: `zaakeinde/domain/`.
// - Er is geen besluit, dus ook geen bezwaar. [P] De teksten; Matthijs stelt ze vast met de pull request.

/** Een Jeugdzaak heeft altijd een aanvraag: dan blijven deze twee over (`sluitredenenBij`). */
export const JEUGDSLUITREDENEN = ['dubbel', 'overleden'] as const satisfies readonly Sluitreden[];
export type Jeugdsluitreden = (typeof JEUGDSLUITREDENEN)[number];

export type RedenNietDoorsturen = 'woonplaats niet in een andere gemeente';

/** Waarom de aanvraag niet naar deze ontvanger kan, of null. De laatste vastlegging van de woonplaats telt. */
export const redenNietDoorsturen = (
  soort: SoortOntvanger,
  woonplaats: Woonplaatsuitkomst | undefined,
): RedenNietDoorsturen | null =>
  soort === 'andere gemeente' && woonplaats !== 'in een andere gemeente'
    ? 'woonplaats niet in een andere gemeente'
    : null;

/**
 * Hoe de ouder het hoort. Null als hij nu niet bevoegd is (R-039): de zaak eindigt dan toch, maar er gaat niets uit. Zweeg de bron, dan is er nog
 * niets te zeggen; dat houdt de use case tegen.
 */
export const kanaalBijEinde = (
  uitkomst: Exclude<Gezagsuitkomst, 'bron niet bereikbaar'>,
  feiten: Parameters<typeof kanaalVoor>[0],
): Bekendmakingskanaal | null => (uitkomst === 'bevoegd' ? kanaalVoor(feiten) : null);

/** Waar het over gaat, zoals het in de bevestiging staat. */
export interface OverDeAanvraag {
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: string;
  readonly kind: string;
}

interface Bevestiging extends OverDeAanvraag {
  /** De dag waarop de consulent het vastlegde. */
  readonly dagtekening: Kalenderdatum;
  /** Wat er nu gebeurt. */
  readonly gevolg: string;
  /** Wat de ouder kan doen als het niet klopt. */
  readonly daarna: string;
}

/** De inhoud van het bericht (momentopname, B-007 art. 2:25) en van de brief. */
export interface Jeugddoorstuurbevestiging extends Bevestiging, Doorsturing {}

export const JEUGDDOORSTUURBEVESTIGING_VELDEN = [
  'dagtekening',
  'aanvraagdatum',
  'voorziening',
  'kind',
  'soort',
  'naar',
  'doorgestuurdOp',
  'reden',
  'gevolg',
  'daarna',
] as const satisfies readonly (keyof Jeugddoorstuurbevestiging)[];

export function bevestigJeugddoorsturing(
  { soort, naar, doorgestuurdOp, reden }: Doorsturing,
  { aanvraagdatum, voorziening, kind }: OverDeAanvraag,
  dagtekening: Kalenderdatum,
): Jeugddoorstuurbevestiging {
  return {
    ...{ dagtekening, aanvraagdatum, voorziening, kind },
    ...{ soort, naar, doorgestuurdOp, reden },
    gevolg:
      'Wij stuurden alleen uw aanvraag door, niet de rest van de gegevens. Onze gemeente behandelt uw aanvraag niet verder. ' +
      'U krijgt er van ons geen besluit over.',
    daarna:
      'Klopt dit niet, of bent u het er niet mee eens? Neem dan contact op met onze gemeente. Wilt u toch jeugdhulp van onze gemeente, ' +
      'dan kunt u opnieuw een aanvraag doen.',
  };
}

export interface Jeugdsluitbevestiging extends Bevestiging {
  readonly geslotenOp: Kalenderdatum;
  /** Waarom, in een zin voor de ouder. */
  readonly reden: string;
}

export const JEUGDSLUITBEVESTIGING_VELDEN = [
  'dagtekening',
  'aanvraagdatum',
  'voorziening',
  'kind',
  'geslotenOp',
  'reden',
  'gevolg',
  'daarna',
] as const satisfies readonly (keyof Jeugdsluitbevestiging)[];

/** Alleen bij `dubbel`: na een overlijden krijgt niemand een bericht of een brief (R-096). */
export function bevestigJeugdsluiting(
  {
    geslotenOp,
    andereZaak,
  }: {
    readonly geslotenOp: Kalenderdatum;
    /** Het zaaknummer van de zaak die doorloopt, of null als deze ouder die niet zelf aanvroeg: dan mag hij het niet zien (R-040). */
    readonly andereZaak: string | null;
  },
  { aanvraagdatum, voorziening, kind }: OverDeAanvraag,
): Jeugdsluitbevestiging {
  return {
    ...{ dagtekening: geslotenOp, aanvraagdatum, voorziening, kind, geslotenOp },
    reden:
      andereZaak === null
        ? 'Wij behandelen deze hulpvraag al in een andere zaak. Daarmee gaan wij verder.'
        : `U vroeg deze jeugdhulp ook aan in de zaak met zaaknummer ${andereZaak}. Met die aanvraag gaan wij verder.`,
    gevolg: 'De gemeente doet niets meer met deze aanvraag. U krijgt er geen besluit over.',
    daarna: 'Klopt dit niet? Neem dan contact op met de gemeente. Wij kunnen uw zaak weer openen.',
  };
}
