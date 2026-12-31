import { type Kalenderdatum, formatteerLang, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-088 Een aanvraag afwijzen (docs/context/wmo-aanvraag/regels.md; ADR-0055, optie 1A).
// - B-001, Wmo 2015 art. 2.3.5 lid 1, 3, 4 en 6, en art. 2.3.8 lid 3 [F]: waarop het college een maatwerkvoorziening kan weigeren.
// - B-115, B-116 en B-117 [F]: afwijzen omdat iemand niet meewerkt, hield stand waar de gemeente kon laten zien wat zij vroeg.
// - De vaste lijst, en dat het systeem nooit zelf een afwijzing voorstelt [P]. De consulent kiest en schrijft de motivering.
// Het systeem toetst alleen of een grond bij de voorziening kan en of er is ingevuld wat erbij hoort. Of de grond klopt, beoordeelt het niet.

export const UITKOMSTEN = ['toekenning', 'afwijzing'] as const;
export type Uitkomst = (typeof UITKOMSTEN)[number];

export const AFWIJZINGSGRONDEN = ['eigen mogelijkheden', 'andere wet', 'andere gemeente', 'werkt niet mee'] as const;
export type Afwijzingsgrond = (typeof AFWIJZINGSGRONDEN)[number];

/** Kort: het staat naast de motivering, en in de brief. Vrije tekst met persoonsgegevens: nooit loggen. */
export const GEVRAAGD_MAX = 2_000;
/** [P] Tegen een vergissing: zo vaak vraagt een gemeente niet. */
export const GEVRAAGD_OP_MAX = 20;

/**
 * [F] B-056: beschermd wonen (15), opvang (16), spoedopvang (17) en de rest daarvan (18). Daarvoor geldt art. 2.3.5 lid 4 en niet lid 3, en is
 * elke ingezetene van Nederland welkom (lid 1 onder b).
 */
const OPVANG_EN_BESCHERMD_WONEN: readonly string[] = ['15', '16', '17', '18'];

/** Zonder product is de categorie niet bekend [A]: dan geldt de voorziening als een gewone. */
export const isOpvangOfBeschermdWonen = (categorie: string | null): boolean =>
  categorie !== null && OPVANG_EN_BESCHERMD_WONEN.includes(categorie);

/** Wat de consulent bij een afwijzing vastlegt, naast de motivering. Een concept mag onvolledig zijn. */
export interface Afwijzing {
  readonly gronden: readonly Afwijzingsgrond[];
  /** Alleen bij `werkt niet mee`: wat de gemeente vroeg, en op welke dagen, de vroegste eerst. */
  readonly gevraagd: string | null;
  readonly gevraagdOp: readonly Kalenderdatum[];
  /** Steunt de afwijzing op gegevens die afwijken van wat de cliënt zelf gaf (R-089)? Null zolang de consulent dat niet beantwoordde. */
  readonly steuntOpAfwijkendeGegevens: boolean | null;
  /** Gaat het om opvang of beschermd wonen? Van het systeem; ligt vast, zodat het artikel in de brief niet verandert als het product verandert. */
  readonly opvang: boolean;
}

export interface Afwijzingsinvoer {
  readonly gronden?: readonly string[] | null | undefined;
  readonly gevraagd?: string | null | undefined;
  readonly gevraagdOp?: readonly string[] | null | undefined;
  readonly steuntOpAfwijkendeGegevens?: boolean | null | undefined;
}

export interface Afwijzingsfeiten {
  readonly meldingsdatum: Kalenderdatum;
  readonly vandaag: Kalenderdatum;
  readonly opvang: boolean;
}

export type Afwijzingsfout =
  | 'grond staat niet in de lijst'
  | 'grond dubbel'
  | 'grond kan niet bij opvang of beschermd wonen'
  | 'wat er gevraagd is te lang'
  | 'te veel dagen'
  | 'dag van vragen is geen datum'
  | 'dag van vragen voor de melding'
  | 'dag van vragen in de toekomst';

const isGrond = (waarde: string): waarde is Afwijzingsgrond =>
  (AFWIJZINGSGRONDEN as readonly string[]).includes(waarde);

/** Welke gronden bij deze voorziening kunnen [F]: opvang en beschermd wonen zijn er voor elke ingezetene van Nederland (art. 2.3.5 lid 1 onder b). */
export const mogelijkeGronden = (opvang: boolean): readonly Afwijzingsgrond[] =>
  AFWIJZINGSGRONDEN.filter((grond) => !(opvang && grond === 'andere gemeente'));

function leesDag(waarde: string): Kalenderdatum | undefined {
  try {
    return kalenderdatum(waarde.trim());
  } catch {
    return undefined;
  }
}

/** De vorm; leeg mag, fout niet. Wat bij `werkt niet mee` hoort, telt niet zonder die grond. */
export function toetsAfwijzing(
  invoer: Afwijzingsinvoer,
  { meldingsdatum, vandaag, opvang }: Afwijzingsfeiten,
):
  { readonly geldig: true; readonly afwijzing: Afwijzing } | { readonly geldig: false; readonly fout: Afwijzingsfout } {
  const fout = (f: Afwijzingsfout) => ({ geldig: false, fout: f }) as const;
  const gekozen = invoer.gronden ?? [];
  if (!gekozen.every(isGrond)) return fout('grond staat niet in de lijst');
  if (new Set(gekozen).size !== gekozen.length) return fout('grond dubbel');
  if (!gekozen.every((grond) => mogelijkeGronden(opvang).includes(grond))) {
    return fout('grond kan niet bij opvang of beschermd wonen');
  }
  // Altijd in de volgorde van de lijst: een andere volgorde van aanklikken is geen ander concept.
  const gronden = AFWIJZINGSGRONDEN.filter((grond) => gekozen.includes(grond));
  const vast = { gronden, steuntOpAfwijkendeGegevens: invoer.steuntOpAfwijkendeGegevens ?? null, opvang };
  if (!gronden.includes('werkt niet mee')) {
    return { geldig: true, afwijzing: { ...vast, gevraagd: null, gevraagdOp: [] } };
  }
  const gevraagd = (invoer.gevraagd ?? '').trim();
  if (gevraagd.length > GEVRAAGD_MAX) return fout('wat er gevraagd is te lang');
  const ingevuld = (invoer.gevraagdOp ?? []).filter((dag) => dag.trim() !== '');
  if (ingevuld.length > GEVRAAGD_OP_MAX) return fout('te veel dagen');
  const dagen = ingevuld.map(leesDag);
  if (!dagen.every((dag): dag is Kalenderdatum => dag !== undefined)) return fout('dag van vragen is geen datum');
  if (dagen.some((dag) => dag < meldingsdatum)) return fout('dag van vragen voor de melding');
  if (dagen.some((dag) => dag > vandaag)) return fout('dag van vragen in de toekomst');
  const gevraagdOp = [...new Set(dagen)].sort();
  return { geldig: true, afwijzing: { ...vast, gevraagd: gevraagd === '' ? null : gevraagd, gevraagdOp } };
}

export const DELEN_VAN_EEN_AFWIJZING = [
  'gronden',
  'motivering',
  'gevraagd',
  'gevraagdOp',
  'steuntOpAfwijkendeGegevens',
] as const;
export type DeelVanEenAfwijzing = (typeof DELEN_VAN_EEN_AFWIJZING)[number];

/** Wat ontbreekt om een afwijzing aan te bieden of vast te stellen; leeg als alles er is. */
export function ontbrekendBijAfwijzing(motivering: string | null, afwijzing: Afwijzing): DeelVanEenAfwijzing[] {
  const werktNietMee = afwijzing.gronden.includes('werkt niet mee');
  const leeg: Record<DeelVanEenAfwijzing, boolean> = {
    gronden: afwijzing.gronden.length === 0,
    motivering: motivering === null,
    gevraagd: werktNietMee && afwijzing.gevraagd === null,
    gevraagdOp: werktNietMee && afwijzing.gevraagdOp.length === 0,
    steuntOpAfwijkendeGegevens: afwijzing.steuntOpAfwijkendeGegevens === null,
  };
  return DELEN_VAN_EEN_AFWIJZING.filter((deel) => leeg[deel]);
}

export function zelfdeAfwijzing(a: Afwijzing | null, b: Afwijzing | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.gronden.join() === b.gronden.join() &&
    a.gevraagd === b.gevraagd &&
    a.gevraagdOp.join() === b.gevraagdOp.join() &&
    a.steuntOpAfwijkendeGegevens === b.steuntOpAfwijkendeGegevens &&
    a.opvang === b.opvang
  );
}

/** Eén grond zoals ze in het besluit staat: wat ze betekent, met het artikel (B-007 art. 3:47). */
export interface Grondtekst {
  readonly grond: Afwijzingsgrond;
  readonly artikel: string;
  /** [P] De zin voor de cliënt; Matthijs stelt haar vast met de pull request. */
  readonly uitleg: string;
}

/** Het artikel in de Wmo 2015 bij een grond (B-001 [F]). */
export function artikelBij(grond: Afwijzingsgrond, opvang: boolean): string {
  switch (grond) {
    case 'eigen mogelijkheden':
      return opvang ? 'art. 2.3.5 lid 4' : 'art. 2.3.5 lid 3';
    case 'andere wet':
      return 'art. 2.3.5 lid 6';
    case 'andere gemeente':
      return 'art. 2.3.5 lid 1 onder a';
    case 'werkt niet mee':
      return 'art. 2.3.8 lid 3';
  }
}

const opsomming = (delen: readonly string[]): string =>
  delen.length < 2 ? (delen[0] ?? '') : `${delen.slice(0, -1).join(', ')} en ${delen.at(-1)}`;

function uitlegBij(grond: Afwijzingsgrond, { gevraagdOp }: Afwijzing): string {
  switch (grond) {
    case 'eigen mogelijkheden':
      return 'U kunt dit oplossen zonder deze ondersteuning: zelf, met hulp van mensen om u heen of met een voorziening die voor iedereen is.';
    case 'andere wet':
      return 'U kunt hiervoor zorg krijgen uit de Wet langdurige zorg.';
    case 'andere gemeente':
      return 'U woont in een andere gemeente. Die gemeente beslist over uw ondersteuning.';
    case 'werkt niet mee':
      return (
        'Wij konden niet vaststellen of u recht heeft op ondersteuning, omdat u niet meewerkte aan het onderzoek. ' +
        `Wij vroegen u hierom op ${opsomming(gevraagdOp.map(formatteerLang))}.`
      );
  }
}

export const grondenInHetBesluit = (afwijzing: Afwijzing): Grondtekst[] =>
  afwijzing.gronden.map((grond) => ({
    grond,
    artikel: artikelBij(grond, afwijzing.opvang),
    uitleg: uitlegBij(grond, afwijzing),
  }));

/** Het wettelijk voorschrift bij een afwijzing (B-007 art. 3:47 lid 1): de artikelen van de gekozen gronden. */
export const voorschriftBijAfwijzing = ({ gronden, opvang }: Pick<Afwijzing, 'gronden' | 'opvang'>): string =>
  gronden.length === 0
    ? 'Wmo 2015, art. 2.3.5'
    : `Wmo 2015, ${opsomming(gronden.map((grond) => artikelBij(grond, opvang)))}`;
