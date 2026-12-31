import { type Kalenderdatum, formatteerLang, kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import type { Voorziening } from './aanvraag.js';
import type { Afwijzing } from './afwijzing.js';

// R-089 Eerst laten reageren (docs/context/wmo-aanvraag/regels.md; ADR-0055).
// - B-007, Awb art. 4:7 lid 1 [F]: steunt een afwijzing op gegevens over de aanvrager die afwijken van wat hij zelf gaf, dan kan hij eerst zijn
//   zienswijze geven. Art. 4:9 [F]: naar keuze schriftelijk of mondeling.
// - De termijn die de consulent kiest, hoogstens acht weken, en het vastleggen van de reactie [P]. De beslistermijn loopt door.

export const REACTIEWEGEN = ['brief', 'e-mail', 'telefoon', 'balie'] as const;
export type Reactieweg = (typeof REACTIEWEGEN)[number];

/** Vrije tekst met persoonsgegevens, ook van een ander dan de cliënt: nooit loggen. */
export const AFWIJKING_MAX = 2_000;
export const REACTIE_MAX = 2_000;
/** [P] Tegen een tikfout, zoals bij de aanvulling van inkomen (R-063 van inkomen). */
const MAX_WEKEN = 8;

export interface Reactieverzoek {
  /** Welke gegevens afwijken van wat de cliënt zelf gaf. */
  readonly afwijking: string;
  readonly gevraagdOp: Kalenderdatum;
  /** De laatste dag om te reageren. */
  readonly uiterlijk: Kalenderdatum;
}

export interface Reactie {
  /** De dag waarop de cliënt reageerde. */
  readonly gereageerdOp: Kalenderdatum;
  readonly weg: Reactieweg;
  /** In het kort wat de cliënt zei. */
  readonly inhoud: string;
}

export type Reactieverzoekfout =
  | 'afwijking ontbreekt'
  | 'afwijking te lang'
  | 'uiterste dag is geen datum'
  | 'uiterste dag niet na vandaag'
  | 'uiterste dag te ver weg';

export type Reactiefout =
  | 'onbekende manier van reageren'
  | 'dag van reageren is geen datum'
  | 'dag van reageren in de toekomst'
  | 'dag van reageren voor de vraag'
  | 'reactie ontbreekt'
  | 'reactie te lang';

function leesDag(waarde: string | undefined): Kalenderdatum | undefined {
  try {
    return kalenderdatum((waarde ?? '').trim());
  } catch {
    return undefined;
  }
}

export function toetsReactieverzoek(
  invoer: { readonly afwijking?: string | undefined; readonly uiterlijk?: string | undefined },
  vandaag: Kalenderdatum,
):
  | { readonly geldig: true; readonly verzoek: Reactieverzoek }
  | { readonly geldig: false; readonly fout: Reactieverzoekfout } {
  const fout = (f: Reactieverzoekfout) => ({ geldig: false, fout: f }) as const;
  const afwijking = (invoer.afwijking ?? '').trim();
  if (afwijking === '') return fout('afwijking ontbreekt');
  if (afwijking.length > AFWIJKING_MAX) return fout('afwijking te lang');
  const uiterlijk = leesDag(invoer.uiterlijk);
  if (uiterlijk === undefined) return fout('uiterste dag is geen datum');
  if (uiterlijk <= vandaag) return fout('uiterste dag niet na vandaag');
  if (uiterlijk > plusDagen(vandaag, 7 * MAX_WEKEN)) return fout('uiterste dag te ver weg');
  return { geldig: true, verzoek: { afwijking, gevraagdOp: vandaag, uiterlijk } };
}

/** Een reactie van na de laatste dag mag ook: de consulent kan er nog iets mee. */
export function toetsReactie(
  invoer: {
    readonly dag?: string | undefined;
    readonly weg?: string | undefined;
    readonly inhoud?: string | undefined;
  },
  feiten: { readonly gevraagdOp: Kalenderdatum; readonly vandaag: Kalenderdatum },
): { readonly geldig: true; readonly reactie: Reactie } | { readonly geldig: false; readonly fout: Reactiefout } {
  const fout = (f: Reactiefout) => ({ geldig: false, fout: f }) as const;
  const weg = REACTIEWEGEN.find((w) => w === invoer.weg);
  if (weg === undefined) return fout('onbekende manier van reageren');
  const gereageerdOp = leesDag(invoer.dag);
  if (gereageerdOp === undefined) return fout('dag van reageren is geen datum');
  if (gereageerdOp > feiten.vandaag) return fout('dag van reageren in de toekomst');
  if (gereageerdOp < feiten.gevraagdOp) return fout('dag van reageren voor de vraag');
  const inhoud = (invoer.inhoud ?? '').trim();
  if (inhoud === '') return fout('reactie ontbreekt');
  if (inhoud.length > REACTIE_MAX) return fout('reactie te lang');
  return { geldig: true, reactie: { gereageerdOp, weg, inhoud } };
}

/** Loopt de vraag nog: is er geen reactie, en is de laatste dag niet voorbij? */
export const isReactieOpen = (
  verzoek: { readonly uiterlijk: Kalenderdatum; readonly reactie: Reactie | null },
  vandaag: Kalenderdatum,
): boolean => verzoek.reactie === null && vandaag <= verzoek.uiterlijk;

/**
 * Waarom een afwijzing nog niet kan worden aangeboden, of null. Alleen als ze steunt op gegevens die afwijken: dan is de cliënt eerst
 * aan zet. De laatste vraag telt.
 */
export function redenEerstReageren(
  afwijzing: Pick<Afwijzing, 'steuntOpAfwijkendeGegevens'> | null,
  laatste: { readonly uiterlijk: Kalenderdatum; readonly reactie: Reactie | null } | undefined,
  vandaag: Kalenderdatum,
): 'reactie nog niet gevraagd' | 'reactie afwachten' | null {
  if (afwijzing?.steuntOpAfwijkendeGegevens !== true) return null;
  if (laatste === undefined) return 'reactie nog niet gevraagd';
  return isReactieOpen(laatste, vandaag) ? 'reactie afwachten' : null;
}

/** De vraag aan de cliënt: de inhoud van het bericht (momentopname, B-007 art. 2:25) en van de brief. */
export interface Reactievraag {
  /** De dag waarop de gemeente het vroeg. */
  readonly dagtekening: Kalenderdatum;
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: Voorziening;
  readonly aanleiding: string;
  readonly afwijking: string;
  readonly uiterlijk: Kalenderdatum;
  /** Hoe de cliënt kan reageren. */
  readonly hoe: string;
  /** Wat er gebeurt als hij niet reageert. */
  readonly gevolg: string;
}

export const REACTIEVRAAG_VELDEN = [
  'dagtekening',
  'aanvraagdatum',
  'voorziening',
  'aanleiding',
  'afwijking',
  'uiterlijk',
  'hoe',
  'gevolg',
] as const satisfies readonly (keyof Reactievraag)[];

/** [P] De drie teksten; Matthijs stelt ze vast met de pull request. */
const AANLEIDING =
  'De gemeente heeft gegevens die anders zijn dan wat u zelf vertelde. Daardoor kan het zijn dat uw aanvraag wordt afgewezen. ' +
  'Voordat de gemeente beslist, mag u hierop reageren (Algemene wet bestuursrecht, art. 4:7).';
const GEVOLG = 'Horen wij niets van u, dan beslissen wij met de gegevens die wij hebben.';

export function stelReactievraagOp(
  { afwijking, gevraagdOp, uiterlijk }: Reactieverzoek,
  aanvraag: { readonly aanvraagdatum: Kalenderdatum; readonly voorziening: Voorziening },
): Reactievraag {
  const { id, naam } = aanvraag.voorziening;
  return {
    dagtekening: gevraagdOp,
    aanvraagdatum: aanvraag.aanvraagdatum,
    voorziening: { id, naam },
    aanleiding: AANLEIDING,
    afwijking,
    uiterlijk,
    hoe: `Dat kan tot en met ${formatteerLang(uiterlijk)}: met een brief of e-mail, per telefoon of aan de balie. U kiest zelf hoe.`,
    gevolg: GEVOLG,
  };
}
