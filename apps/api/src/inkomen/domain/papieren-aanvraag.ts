import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { inkomensmaand } from './aanvraagformulier.js';
import { type Centen, centen } from './centen.js';
import type { Feitwaarde, Inkomensfeit } from './inkomensfeit.js';
import { type Huishouden, type Parameterrij, parameterVoor } from './parameters.js';
import type { Leefvorm } from './route.js';

// R-097 Een aanvraag op papier aannemen (docs/context/inkomen/regels.md; akkoord van Matthijs op 2027-01-02).
// - B-073 art. 41 lid 2 en 43 lid 1 en B-007 art. 4:1 [F]: wie schriftelijk aanvraagt bij de gemeente, heeft aangevraagd. Het portaal is geen plicht.
// - De dag waarop de brief binnenkwam telt, niet de dag waarop iemand haar invoert. Daarmee begint de beslistermijn (B-007 art. 4:13 [F]; R-061).
// - Verplicht zijn de scan en die dag. Wat de brief niet zegt, blijft onbekend; niemand vult het in, en de consulent vraagt erom (B-007 art. 4:5 [F]) [P].
// - Een advocaat kan de brief sturen. De aanvraag is dan van de inwoner (V-I12), en het systeem houdt bij van welk kantoor ze kwam [P].

/** Hoe een aanvraag binnenkwam. */
export const AANVRAAGWEGEN = ['portaal', 'post', 'balie'] as const;
export type Aanvraagweg = (typeof AANVRAAGWEGEN)[number];
export const PAPIERWEGEN = ['post', 'balie'] as const satisfies readonly Aanvraagweg[];
export type Papierweg = (typeof PAPIERWEGEN)[number];

/** Het kantoor van de advocaat die de brief stuurde. */
export interface Kantoor {
  readonly naam: string;
  /** Vraagt het kantoor om het geld zelf te krijgen? Dan gaat de aanvraag buiten het systeem om. */
  readonly wilBetaling: boolean;
}

/** Wat de brief over de inwoner zegt; null waar ze niets zegt. */
export interface Briefgegevens {
  readonly leefvorm: Leefvorm | null;
  /** Netto, over de maand vóór de dag van ontvangst. */
  readonly maandinkomen: Centen | null;
  /** `bedrag` is null als het vermogen niet boven de grens ligt. */
  readonly vermogen: { readonly getoondeGrens: Centen; readonly bedrag: Centen | null } | null;
  /** De partner tekende mee: dan is er schriftelijke toestemming (R-098; B-073 art. 43 lid 2 [F]). */
  readonly partnerStemtIn: boolean;
}

export type Papierfout =
  | 'datum in de toekomst'
  | 'geen vermogensgrens bekend'
  | 'grens gewijzigd'
  | 'vermogen niet boven de grens'
  | 'geen naam van het kantoor'
  | 'naam van het kantoor te lang';

/** [P] Een grens tegen misbruik. */
export const MAX_KANTOOR = 200;

/** Waarom deze aanvraag zo niet kan worden aangenomen, of null. `grens` is de vermogensgrens op de dag van ontvangst, null als die niet bekend is. */
export function papierfout(
  {
    ontvangenOp,
    vermogen,
    kantoor,
  }: Pick<Briefgegevens, 'vermogen'> & {
    readonly ontvangenOp: Kalenderdatum;
    readonly kantoor: Kantoor | null;
  },
  vandaag: Kalenderdatum,
  grens: Centen | null,
): Papierfout | null {
  if (ontvangenOp > vandaag) return 'datum in de toekomst';
  if (grens === null) return 'geen vermogensgrens bekend';
  if (vermogen !== null && vermogen.getoondeGrens !== grens) return 'grens gewijzigd';
  if (vermogen !== null && vermogen.bedrag !== null && vermogen.bedrag <= grens) return 'vermogen niet boven de grens';
  if (kantoor === null) return null;
  if (kantoor.naam.trim() === '') return 'geen naam van het kantoor';
  return kantoor.naam.length > MAX_KANTOOR ? 'naam van het kantoor te lang' : null;
}

/** Wat de brief zei, terug uit de feiten die eruit kwamen. */
export function gegevensUitDeBrief(feiten: readonly Inkomensfeit[]): Briefgegevens {
  const gegevens = {
    leefvorm: null,
    maandinkomen: null,
    vermogen: null,
    partnerStemtIn: false,
  } satisfies Briefgegevens;
  return feiten.reduce<Briefgegevens>((tot, feit) => {
    if (feit.soort === 'inkomen') return { ...tot, maandinkomen: feit.bedrag };
    if (feit.soort === 'vermogen')
      return { ...tot, vermogen: { getoondeGrens: feit.getoondeGrens, bedrag: feit.bedrag } };
    if (feit.soort === 'toestemming partner') return { ...tot, partnerStemtIn: feit.toestemming === 'ja' };
    return feit.soort === 'leefvorm' ? { ...tot, leefvorm: feit.leefvorm } : tot;
  }, gegevens);
}

/** Zeggen twee brieven hetzelfde? Voor een verzoek dat nog een keer komt (ADR-0046). */
export const zijnDezelfdeGegevens = (a: Briefgegevens, b: Briefgegevens): boolean =>
  a.leefvorm === b.leefvorm &&
  a.maandinkomen === b.maandinkomen &&
  a.vermogen?.getoondeGrens === b.vermogen?.getoondeGrens &&
  a.vermogen?.bedrag === b.vermogen?.bedrag &&
  a.partnerStemtIn === b.partnerStemtIn;

/** De vermogensgrens op een dag (R-065), of null als ze dan niet bekend is. Met de partner bij de aanvraag geldt die voor gehuwden (R-099). */
export function vermogensgrensOp(
  parameters: readonly Parameterrij[],
  dag: Kalenderdatum,
  huishouden: Huishouden,
): Centen | null {
  const grens = parameterVoor(parameters, `vermogensgrens ${huishouden}`, dag);
  return grens === null ? null : centen(grens.waarde);
}

/** De feiten uit de brief, in de volgorde van het formulier; leeg als ze niets zegt. De gemeente wist ze op de dag van ontvangst. */
export function feitenUitDeBrief(
  { leefvorm, maandinkomen, vermogen, partnerStemtIn }: Briefgegevens,
  ontvangenOp: Kalenderdatum,
): readonly Inkomensfeit[] {
  const waarden: (Feitwaarde & { readonly geldtVanaf: Kalenderdatum })[] = [
    ...(maandinkomen === null
      ? []
      : [{ soort: 'inkomen', bedrag: maandinkomen, geldtVanaf: inkomensmaand(ontvangenOp) } as const]),
    ...(vermogen === null ? [] : [{ soort: 'vermogen', ...vermogen, geldtVanaf: ontvangenOp } as const]),
    ...(leefvorm === null ? [] : [{ soort: 'leefvorm', leefvorm, geldtVanaf: ontvangenOp } as const]),
    // Zonder handtekening is er nog geen antwoord: de consulent vraagt erom.
    ...(partnerStemtIn ? [{ soort: 'toestemming partner', toestemming: 'ja', geldtVanaf: ontvangenOp } as const] : []),
  ];
  return waarden.map((waarde, i) => ({ ...waarde, volgnummer: i + 1, bekendOp: ontvangenOp, vervangt: null }));
}
