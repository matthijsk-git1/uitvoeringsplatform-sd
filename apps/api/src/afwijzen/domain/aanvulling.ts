import { type Kalenderdatum, formatteerLang, kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import { REACTIEWEGEN, type Reactieweg } from './reactieverzoek.js';

// R-090 van wmo-aanvraag en R-094 van jeugd: om aanvulling vragen en niet behandelen (docs/context/wmo-aanvraag/regels.md; ADR-0055). Voor elk domein
// gelijk; Inkomen heeft een eigen versie met een vaste lijst stukken (R-061 en R-063 van inkomen).
// - B-007, Awb art. 4:5 lid 1 onder c en lid 4 [F]: zijn de gegevens onvoldoende en kreeg de aanvrager een termijn om aan te vullen, dan kan het college
//   besluiten de aanvraag niet te behandelen, bekend binnen vier weken na die termijn.
// - Art. 4:15 lid 1 onder a [F]: de beslistermijn staat stil vanaf de dag na de vraag, tot de dag waarop de aanvraag is aangevuld of de termijn
//   ongebruikt voorbij is. B-105 r.o. 3.3 [F]: wat erbij komt, zijn de dagen van de vraag tot de aanvulling.
// - Eén keer per aanvraag, hoogstens acht weken, en de dag van binnenkomen telt, niet die van vastleggen [P].

/** Per stuk een korte omschrijving; vrije tekst: nooit loggen. */
export const STUK_MAX = 200;
/** [P] Tegen een vergissing. */
export const STUKKEN_MAX = 10;
/** [P] Tegen een tikfout, zoals bij de reactie (R-089). */
const MAX_WEKEN = 8;
/** Vier weken na de laatste dag. */
export const DAGEN_OM_NIET_TE_BEHANDELEN = 28;

export interface Aanvulverzoek {
  /** Wat er ontbreekt, in de woorden van de consulent. Een stuk heet naar zijn plek: 1 is het eerste. */
  readonly stukken: readonly string[];
  readonly gevraagdOp: Kalenderdatum;
  /** De laatste dag om aan te vullen. */
  readonly uiterlijk: Kalenderdatum;
}

export interface Ontvangst {
  readonly stuk: number;
  readonly ontvangenOp: Kalenderdatum;
  readonly weg: Reactieweg;
}

export interface Aanvulling {
  readonly verzoek: Aanvulverzoek;
  readonly ontvangen: readonly Ontvangst[];
}

export type Aanvulverzoekfout =
  | 'geen stuk ingevuld'
  | 'te veel stukken'
  | 'stuk te lang'
  | 'stuk dubbel'
  | 'uiterste dag is geen datum'
  | 'uiterste dag niet na vandaag'
  | 'uiterste dag te ver weg';

export type Ontvangstfout =
  | 'stuk niet gevraagd'
  | 'stuk is er al'
  | 'onbekende manier van ontvangen'
  | 'dag van ontvangen is geen datum'
  | 'dag van ontvangen in de toekomst'
  | 'dag van ontvangen voor de vraag';

function leesDag(waarde: string | undefined): Kalenderdatum | undefined {
  try {
    return kalenderdatum((waarde ?? '').trim());
  } catch {
    return undefined;
  }
}

export function toetsAanvulverzoek(
  invoer: { readonly stukken?: readonly string[] | undefined; readonly uiterlijk?: string | undefined },
  vandaag: Kalenderdatum,
):
  | { readonly geldig: true; readonly verzoek: Aanvulverzoek }
  | { readonly geldig: false; readonly fout: Aanvulverzoekfout } {
  const fout = (f: Aanvulverzoekfout) => ({ geldig: false, fout: f }) as const;
  const stukken = (invoer.stukken ?? []).map((stuk) => stuk.trim()).filter((stuk) => stuk !== '');
  if (stukken.length === 0) return fout('geen stuk ingevuld');
  if (stukken.length > STUKKEN_MAX) return fout('te veel stukken');
  if (stukken.some((stuk) => stuk.length > STUK_MAX)) return fout('stuk te lang');
  if (new Set(stukken.map((stuk) => stuk.toLowerCase())).size !== stukken.length) return fout('stuk dubbel');
  const uiterlijk = leesDag(invoer.uiterlijk);
  if (uiterlijk === undefined) return fout('uiterste dag is geen datum');
  if (uiterlijk <= vandaag) return fout('uiterste dag niet na vandaag');
  if (uiterlijk > plusDagen(vandaag, 7 * MAX_WEKEN)) return fout('uiterste dag te ver weg');
  return { geldig: true, verzoek: { stukken, gevraagdOp: vandaag, uiterlijk } };
}

/** Een stuk van na de laatste dag mag ook: dan beslist de gemeente op de aanvraag zelf. */
export function toetsOntvangst(
  invoer: { readonly stuk: number; readonly dag?: string | undefined; readonly weg?: string | undefined },
  { verzoek, ontvangen }: Aanvulling,
  vandaag: Kalenderdatum,
): { readonly geldig: true; readonly ontvangst: Ontvangst } | { readonly geldig: false; readonly fout: Ontvangstfout } {
  const fout = (f: Ontvangstfout) => ({ geldig: false, fout: f }) as const;
  const { stuk } = invoer;
  if (verzoek.stukken[stuk - 1] === undefined) return fout('stuk niet gevraagd');
  if (ontvangen.some((o) => o.stuk === stuk)) return fout('stuk is er al');
  const weg = REACTIEWEGEN.find((w) => w === invoer.weg);
  if (weg === undefined) return fout('onbekende manier van ontvangen');
  const ontvangenOp = leesDag(invoer.dag);
  if (ontvangenOp === undefined) return fout('dag van ontvangen is geen datum');
  if (ontvangenOp > vandaag) return fout('dag van ontvangen in de toekomst');
  if (ontvangenOp < verzoek.gevraagdOp) return fout('dag van ontvangen voor de vraag');
  return { geldig: true, ontvangst: { stuk, ontvangenOp, weg } };
}

export type Aanvulstand = 'wacht' | 'compleet' | 'termijn verstreken';

export interface Gevraagdstuk {
  readonly stuk: number;
  readonly omschrijving: string;
  /** Null zolang het er niet is. */
  readonly ontvangenOp: Kalenderdatum | null;
  readonly weg: Reactieweg | null;
}

export interface StandVanDeAanvulling {
  readonly stand: Aanvulstand;
  readonly stukken: readonly Gevraagdstuk[];
}

export function standVanDeAanvulling({ verzoek, ontvangen }: Aanvulling, vandaag: Kalenderdatum): StandVanDeAanvulling {
  const stukken = verzoek.stukken.map((omschrijving, plek) => {
    const er = ontvangen.find((o) => o.stuk === plek + 1 && o.ontvangenOp <= vandaag);
    return { stuk: plek + 1, omschrijving, ontvangenOp: er?.ontvangenOp ?? null, weg: er?.weg ?? null };
  });
  const compleet = stukken.every((s) => s.ontvangenOp !== null);
  return { stand: compleet ? 'compleet' : vandaag > verzoek.uiterlijk ? 'termijn verstreken' : 'wacht', stukken };
}

/** De dagen waarop de beslistermijn stilstaat, beide meegeteld. */
export interface Stilstand {
  readonly eersteDag: Kalenderdatum;
  /** Null zolang ze nog stilstaat. */
  readonly laatsteDag: Kalenderdatum | null;
}

/** Hetzelfde als `stilstandVan`, voor wie de stukken zelf niet kent, zoals de telling bij de signaalgrens (R-077 van wmo-melding). */
export function stilstandBij(
  { gevraagdOp, uiterlijk }: Pick<Aanvulverzoek, 'gevraagdOp' | 'uiterlijk'>,
  /** De dag waarop alles er was; null als er nog iets ontbreekt. */
  aangevuldOp: Kalenderdatum | null,
  vandaag: Kalenderdatum,
): Stilstand | null {
  if (vandaag < gevraagdOp) return null;
  const eersteDag = plusDagen(gevraagdOp, 1);
  const laatsteDag =
    aangevuldOp !== null && aangevuldOp <= uiterlijk ? aangevuldOp : vandaag > uiterlijk ? uiterlijk : null;
  return laatsteDag !== null && laatsteDag < eersteDag ? null : { eersteDag, laatsteDag };
}

/** Null als er niets stilstond: de vraag is van later, of alles kwam nog dezelfde dag. */
export function stilstandVan(aanvulling: Aanvulling, vandaag: Kalenderdatum): Stilstand | null {
  const { stand, stukken } = standVanDeAanvulling(aanvulling, vandaag);
  const laatste = stukken.reduce<Kalenderdatum | null>(
    (a, { ontvangenOp: b }) => (a === null || (b !== null && b > a) ? b : a),
    null,
  );
  return stilstandBij(aanvulling.verzoek, stand === 'compleet' ? laatste : null, vandaag);
}

/**
 * Voor waar het werk ligt (ADR-0053): sinds wanneer de gemeente op stukken wacht, en de dag waarop dat ophield (null zolang ze wacht). Null als er geen vraag
 * is, of als alles dezelfde dag kwam.
 */
export function wachtOpStukken(
  aanvulling: Aanvulling | undefined,
  dag: Kalenderdatum,
): { readonly gevraagdOp: Kalenderdatum; readonly einde: Kalenderdatum | null } | null {
  const stil = aanvulling === undefined ? null : stilstandVan(aanvulling, dag);
  return aanvulling === undefined || stil === null
    ? null
    : { gevraagdOp: aanvulling.verzoek.gevraagdOp, einde: stil.laatsteDag };
}

/** Waarom de gemeente kan besluiten de aanvraag niet te behandelen, en tot en met wanneer. */
export interface NietBehandelen {
  /** Wat er nog ontbreekt. */
  readonly stukken: readonly string[];
  readonly gevraagdOp: Kalenderdatum;
  readonly uiterlijk: Kalenderdatum;
  /** De laatste dag om zo'n besluit bekend te maken. */
  readonly bekendTotEnMet: Kalenderdatum;
}

/** Of de gemeente op deze dag kan besluiten de aanvraag niet te behandelen; null als dat niet kan. Een stuk dat te laat kwam maar er is, telt mee [P]. */
export function nietBehandelenOp(aanvulling: Aanvulling | undefined, dag: Kalenderdatum): NietBehandelen | null {
  if (aanvulling === undefined) return null;
  const { gevraagdOp, uiterlijk } = aanvulling.verzoek;
  const bekendTotEnMet = plusDagen(uiterlijk, DAGEN_OM_NIET_TE_BEHANDELEN);
  if (dag <= uiterlijk || dag > bekendTotEnMet) return null;
  const stukken = standVanDeAanvulling(aanvulling, dag).stukken.flatMap((s) =>
    s.ontvangenOp === null ? [s.omschrijving] : [],
  );
  return stukken.length === 0 ? null : { stukken, gevraagdOp, uiterlijk, bekendTotEnMet };
}

/** De tekst van de vraag, voor het bericht (momentopname, B-007 art. 2:25) en de brief; een domein zet de aanvraag erbij. */
export interface Aanvultekst {
  readonly dagtekening: Kalenderdatum;
  readonly aanleiding: string;
  readonly stukken: readonly string[];
  readonly uiterlijk: Kalenderdatum;
  readonly hoe: string;
  /** Wat het wachten met de beslistermijn doet. */
  readonly termijn: string;
  /** Wat er kan gebeuren als het uitblijft. */
  readonly gevolg: string;
}

export const AANVULTEKST_VELDEN = [
  'dagtekening',
  'aanleiding',
  'stukken',
  'uiterlijk',
  'hoe',
  'termijn',
  'gevolg',
] as const satisfies readonly (keyof Aanvultekst)[];

/** [P] De teksten; Matthijs stelt ze vast met de pull request. */
const AANLEIDING = 'De gemeente kan nog niet op uw aanvraag beslissen. Wij missen dit van u:';
const TERMIJN =
  'Zolang de gemeente wacht, staat de termijn om te beslissen stil. Die dagen komen erbij (Algemene wet bestuursrecht, art. 4:15).';
const GEVOLG =
  'Krijgen wij het niet op tijd, dan kan de gemeente besluiten uw aanvraag niet te behandelen (Algemene wet bestuursrecht, art. 4:5).';

export const stelAanvultekstOp = ({ stukken, gevraagdOp, uiterlijk }: Aanvulverzoek): Aanvultekst => ({
  dagtekening: gevraagdOp,
  aanleiding: AANLEIDING,
  stukken: [...stukken],
  uiterlijk,
  hoe: `U kunt het geven tot en met ${formatteerLang(uiterlijk)}: met een brief of e-mail, per telefoon of aan de balie.`,
  termijn: TERMIJN,
  gevolg: GEVOLG,
});

/** Het wettelijk voorschrift bij niet behandelen (B-007 art. 3:47 lid 1). */
export const VOORSCHRIFT_NIET_BEHANDELEN = 'Algemene wet bestuursrecht, art. 4:5';

/** Wat er in het besluit staat, naast de motivering: wat er ontbreekt, wanneer de gemeente erom vroeg, en dat een nieuwe aanvraag kan. */
export interface NietBehandelentekst {
  readonly ontbreekt: readonly string[];
  readonly gevraagdOp: Kalenderdatum;
  readonly uiterlijk: Kalenderdatum;
  readonly nieuweAanvraag: string;
}

export const NIET_BEHANDELEN_VELDEN = [
  'ontbreekt',
  'gevraagdOp',
  'uiterlijk',
  'nieuweAanvraag',
] as const satisfies readonly (keyof NietBehandelentekst)[];

/** [P] De tekst stelt Matthijs vast met de pull request. */
export const nietBehandelenInHetBesluit = ({
  stukken,
  gevraagdOp,
  uiterlijk,
}: NietBehandelen): NietBehandelentekst => ({
  ontbreekt: [...stukken],
  gevraagdOp,
  uiterlijk,
  nieuweAanvraag: 'U kunt opnieuw een aanvraag doen. Dan telt de dag van uw nieuwe aanvraag.',
});

/** Kwam er na het aanbieden nog een stuk binnen? Dan zagen de toetser en de besluitvormer het niet. */
export const isAangevuldNa = (ontvangen: readonly { readonly op: string }[], aangebodenOp: string): boolean =>
  ontvangen.some((o) => o.op > aangebodenOp);
