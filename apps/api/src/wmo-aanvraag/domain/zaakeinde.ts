import type { Intrekweg } from '../../intrekking/domain/intrekking.js';
import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Doorsturing, SoortOntvanger } from '../../zaakeinde/domain/doorsturen.js';
import type { Sluiting, Sluitreden } from '../../zaakeinde/domain/sluiten.js';

// Wat de cliënt krijgt als de gemeente zijn melding of aanvraag doorstuurt (R-091) of zijn zaak sluit (R-092; docs/context/wmo-aanvraag/regels.md;
// ADR-0055): een bericht in het portaal als momentopname (B-007 art. 2:25), of een brief. [P] De teksten; Matthijs stelt ze vast met de pull
// request. Er is geen besluit, dus ook geen bezwaar.

/** Waar het over gaat: zolang de cliënt niets aanvroeg, de melding. */
export type Betreft = 'melding' | 'aanvraag';

interface Bevestiging {
  /** De dag waarop de consulent het vastlegde. */
  readonly dagtekening: Kalenderdatum;
  readonly betreft: Betreft;
  /** De dag van de melding of de aanvraag. */
  readonly ontvangenOp: Kalenderdatum;
  /** Wat er nu gebeurt. */
  readonly gevolg: string;
  /** Wat de cliënt kan doen als het niet klopt, of als hij toch verder wil. */
  readonly daarna: string;
}

export interface Doorstuurbevestiging extends Bevestiging {
  readonly soort: SoortOntvanger;
  readonly naar: string;
  readonly doorgestuurdOp: Kalenderdatum;
  readonly reden: string;
}

export const DOORSTUURBEVESTIGING_VELDEN = [
  'dagtekening',
  'betreft',
  'ontvangenOp',
  'soort',
  'naar',
  'doorgestuurdOp',
  'reden',
  'gevolg',
  'daarna',
] as const satisfies readonly (keyof Doorstuurbevestiging)[];

export interface Sluitbevestiging extends Bevestiging {
  readonly geslotenOp: Kalenderdatum;
  /** Waarom, in een zin voor de cliënt. */
  readonly reden: string;
}

export const SLUITBEVESTIGING_VELDEN = [
  'dagtekening',
  'betreft',
  'ontvangenOp',
  'geslotenOp',
  'reden',
  'gevolg',
  'daarna',
] as const satisfies readonly (keyof Sluitbevestiging)[];

interface Zaakfeiten {
  readonly dagtekening: Kalenderdatum;
  readonly meldingsdatum: Kalenderdatum;
  /** Null zolang er geen aanvraag is. */
  readonly aanvraagdatum: Kalenderdatum | null;
}

const waarover = ({ meldingsdatum, aanvraagdatum }: Zaakfeiten) =>
  aanvraagdatum === null
    ? ({ betreft: 'melding', ontvangenOp: meldingsdatum } as const)
    : ({ betreft: 'aanvraag', ontvangenOp: aanvraagdatum } as const);

export function bevestigDoorsturing(doorsturing: Doorsturing, feiten: Zaakfeiten): Doorstuurbevestiging {
  const over = waarover(feiten);
  const { soort, naar, doorgestuurdOp, reden } = doorsturing;
  return {
    dagtekening: feiten.dagtekening,
    ...over,
    soort,
    naar,
    doorgestuurdOp,
    reden,
    gevolg:
      `Wij stuurden alleen uw ${over.betreft} door, niet de rest van uw gegevens. Onze gemeente behandelt uw ${over.betreft} niet verder. ` +
      'U krijgt er van ons geen besluit over.',
    daarna:
      'Klopt dit niet, of bent u het er niet mee eens? Neem dan contact op met onze gemeente. Wilt u toch ondersteuning van onze gemeente, ' +
      'dan kunt u een nieuwe melding doen.',
  };
}

const WEG_IN_WOORDEN: Record<Intrekweg, string> = {
  brief: 'per brief',
  'e-mail': 'per e-mail',
  telefoon: 'per telefoon',
  balie: 'aan de balie',
};

function redenVoorDeCliënt({ reden, latenWeten, andereZaak }: Sluiting): string {
  switch (reden) {
    case 'cliënt wil niet verder':
      return latenWeten === null
        ? 'U liet weten dat u niet verder wilt.'
        : `U liet op ${formatteerLang(latenWeten.dag)} ${WEG_IN_WOORDEN[latenWeten.weg]} weten dat u niet verder wilt.`;
    case 'geen aanvraag gedaan':
      return 'Het onderzoek naar uw situatie is klaar. U deed daarna binnen zes weken geen aanvraag.';
    case 'dubbel':
      return `U heeft nog een zaak over hetzelfde bij onze gemeente, met zaaknummer ${andereZaak ?? ''}. Met die zaak gaan wij verder.`;
    case 'overleden':
      throw new Error('Na een overlijden gaat er niets uit (R-092)');
  }
}

const KLOPT_NIET = 'Klopt dit niet? Neem dan contact op met de gemeente. Wij kunnen uw zaak weer openen.';

function daarnaBij(reden: Sluitreden, kanAanvragen: boolean): string {
  if (reden === 'dubbel') return KLOPT_NIET;
  return kanAanvragen
    ? `Wilt u toch ondersteuning? Dan kunt u nog steeds een aanvraag doen. U hoeft niet opnieuw te melden. ${KLOPT_NIET}`
    : `Wilt u toch verder? Laat het de gemeente dan weten. U hoeft niet opnieuw te melden. ${KLOPT_NIET}`;
}

/** Niet bij `overleden`: dan krijgt niemand een bericht of een brief. */
export function bevestigSluiting(
  sluiting: Sluiting,
  feiten: Zaakfeiten & {
    /** R-016: kan de cliënt op deze dag een aanvraag doen? */
    readonly kanAanvragen: boolean;
  },
): Sluitbevestiging {
  const over = waarover(feiten);
  return {
    dagtekening: feiten.dagtekening,
    ...over,
    geslotenOp: sluiting.geslotenOp,
    reden: redenVoorDeCliënt(sluiting),
    gevolg: `De gemeente doet niets meer met deze ${over.betreft}. U krijgt er geen besluit over.`,
    daarna: daarnaBij(sluiting.reden, feiten.kanAanvragen),
  };
}
