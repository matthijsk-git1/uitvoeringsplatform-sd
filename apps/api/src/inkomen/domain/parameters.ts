import { type Kalenderdatum, kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';

// R-065 en R-066 De bedragen en percentages waarmee de berekening rekent (docs/context/inkomen/regels.md; ADR-0048).
// - B-076 [F]: de norm, de vermogensgrens en het drempelbedrag zijn landelijk, met een ingangsdatum.
// - B-073 art. 35 lid 1 en 2, B-080 [F]: wat als draagkracht telt, de periode en of de drempel geldt, kiest de gemeente.
// - Elke naam hoort bij precies één niveau, elke rij heeft een begin en een einde, en zonder rij wordt er niet gerekend: eigen
//   productregel [P] (ADR-0048, optie 3A).
// - Een eigen drempelbedrag ligt nooit boven het landelijke [P] (J7; ADR-0048, aanvulling 2026-12-26).

export type Eenheid = 'centen' | 'honderdste procent' | 'maanden' | 'ja of nee';

export type Parameterniveau = 'landelijk' | 'gemeente';

interface Parametersoort {
  readonly niveau: Parameterniveau;
  readonly eenheid: Eenheid;
  /** Ontbreekt een parameter die mag ontbreken, dan geldt wat de regel zegt. Elke andere houdt het rekenen tegen. */
  readonly magOntbreken: boolean;
}

export const PARAMETERS = {
  'norm alleenstaande': { niveau: 'landelijk', eenheid: 'centen', magOntbreken: false },
  'vermogensgrens alleenstaande': { niveau: 'landelijk', eenheid: 'centen', magOntbreken: false },
  // B-073 art. 21 onder b en 34 lid 3 onder c [F]; ook voor wie ongehuwd samen een huishouding voert (art. 3 lid 2). ADR-0056.
  'norm gehuwden': { niveau: 'landelijk', eenheid: 'centen', magOntbreken: false },
  'vermogensgrens gehuwden': { niveau: 'landelijk', eenheid: 'centen', magOntbreken: false },
  drempelbedrag: { niveau: 'landelijk', eenheid: 'centen', magOntbreken: false },
  'vrijgesteld percentage': { niveau: 'gemeente', eenheid: 'honderdste procent', magOntbreken: false },
  draagkrachtpercentage: { niveau: 'gemeente', eenheid: 'honderdste procent', magOntbreken: false },
  draagkrachtperiode: { niveau: 'gemeente', eenheid: 'maanden', magOntbreken: false },
  'drempelbedrag toepassen': { niveau: 'gemeente', eenheid: 'ja of nee', magOntbreken: false },
  'eigen drempelbedrag': { niveau: 'gemeente', eenheid: 'centen', magOntbreken: true },
  // Tot hoeveel maanden na het ontstaan van de kosten een aanvraag op tijd is (R-064). De berekening gebruikt haar niet.
  aanvraagtermijn: { niveau: 'gemeente', eenheid: 'maanden', magOntbreken: true },
} as const satisfies Readonly<Record<string, Parametersoort>>;

export type Parameternaam = keyof typeof PARAMETERS;

export const PARAMETERNAMEN = Object.keys(PARAMETERS) as readonly Parameternaam[];

/** Eén vastgelegde waarde. Ze verandert nooit; een correctie is een nieuwe rij met een latere registratie. */
export interface Parameterrij {
  readonly id: string;
  readonly naam: Parameternaam;
  /** Een geheel getal in de eenheid van de naam; bij `ja of nee` is 1 ja en 0 nee. */
  readonly waarde: number;
  /** In deze periode is er geen waarde meer; alleen bij een naam die mag ontbreken (R-080 van wmo-melding). `waarde` is dan 0. */
  readonly vervalt: boolean;
  readonly geldtVan: Kalenderdatum;
  /** De laatste dag waarop ze geldt. */
  readonly geldtTotEnMet: Kalenderdatum;
  /** Een bron uit docs/bronnen/bronregister.md, of het beleid van de gemeente. */
  readonly bron: string;
  readonly geregistreerdOp: Date;
}

/** De namen waar de berekening mee rekent; alleen die staan bij een bewaarde berekening. */
export type Rekenparameter = Exclude<Parameternaam, 'aanvraagtermijn'>;

const REKENPARAMETERS = PARAMETERNAMEN.filter((naam): naam is Rekenparameter => naam !== 'aanvraagtermijn');

/** Een rij die geldt. Dat ze niet vervalt, staat er niet bij: anders kwam het in elke berekening die de API laat zien. */
export type GeldendeRij = Omit<Parameterrij, 'vervalt'>;

/** Voor wie de norm en de vermogensgrens gelden. `gehuwden` is ook wie ongehuwd samen een huishouding voert (B-073 art. 3 lid 2 [F]; R-099). */
export const HUISHOUDENS = ['alleenstaande', 'gehuwden'] as const;
export type Huishouden = (typeof HUISHOUDENS)[number];

const PER_HUISHOUDEN = ['norm', 'vermogensgrens'] as const;
type PerHuishouden<H extends Huishouden> = `${(typeof PER_HUISHOUDEN)[number]} ${H}`;

/** De rijen die op één dag voor dit huishouden gelden, een per naam. */
export type ParametersetVoor<H extends Huishouden> = Readonly<
  Record<Exclude<Rekenparameter, 'eigen drempelbedrag' | PerHuishouden<Huishouden>> | PerHuishouden<H>, GeldendeRij> & {
    'eigen drempelbedrag': GeldendeRij | null;
  }
>;
export type Parameterset = ParametersetVoor<'alleenstaande'> | ParametersetVoor<'gehuwden'>;

/** De namen waarmee de berekening voor dit huishouden rekent. */
export const rekenparametersVoor = (huishouden: Huishouden): readonly Rekenparameter[] =>
  REKENPARAMETERS.filter((naam) =>
    HUISHOUDENS.every((h) => h === huishouden || !PER_HUISHOUDEN.some((deel) => naam === `${deel} ${h}`)),
  );

export const huishoudenVan = (parameters: Parameterset): Huishouden =>
  'norm gehuwden' in parameters ? 'gehuwden' : 'alleenstaande';

export const normIn = (parameters: Parameterset): GeldendeRij =>
  'norm gehuwden' in parameters ? parameters['norm gehuwden'] : parameters['norm alleenstaande'];

export const vermogensgrensIn = (parameters: Parameterset): GeldendeRij =>
  'norm gehuwden' in parameters ? parameters['vermogensgrens gehuwden'] : parameters['vermogensgrens alleenstaande'];

export type Parameterkeuze =
  | { readonly soort: 'compleet'; readonly dag: Kalenderdatum; readonly parameters: Parameterset }
  | { readonly soort: 'ontbreekt'; readonly dag: Kalenderdatum; readonly namen: readonly Parameternaam[] }
  | { readonly soort: 'eigen drempelbedrag te hoog'; readonly dag: Kalenderdatum };

const GRENZEN: Readonly<Record<Eenheid, readonly [number, number]>> = {
  centen: [0, 2_147_483_647],
  // Vrijgesteld kan boven 100% liggen, bijvoorbeeld 120% van de norm.
  'honderdste procent': [0, 100_000],
  maanden: [1, 60],
  'ja of nee': [0, 1],
};

/** Waarom een waarde niet bij deze naam past, of null. */
export function parameterfout(naam: Parameternaam, waarde: number): string | null {
  const { eenheid } = PARAMETERS[naam];
  const [laagste, hoogste] = GRENZEN[eenheid];
  if (!Number.isInteger(waarde)) return `${naam} is een geheel getal`;
  // Meer dan alles wat iemand boven de vrijstelling heeft, kan niet als draagkracht tellen.
  const plafond = naam === 'draagkrachtpercentage' ? 10_000 : hoogste;
  return waarde < laagste || waarde > plafond ? `${naam} ligt tussen ${laagste} en ${plafond} (${eenheid})` : null;
}

/** De eerste dag van de maand: die dag bepaalt welke rij en welke rekenregels gelden (R-065). */
export function eersteDagVanDeMaand(datum: Kalenderdatum): Kalenderdatum {
  return kalenderdatum(`${datum.slice(0, 7)}-01`);
}

/**
 * De rijen voor een aanvraag van deze dag: wat gold op de eerste dag van die maand. Van twee rijen voor dezelfde dag telt de laatst
 * geregistreerde.
 */
export function kiesParameters(
  rijen: readonly Parameterrij[],
  aangevraagdOp: Kalenderdatum,
  huishouden: Huishouden = 'alleenstaande',
): Parameterkeuze {
  const dag = eersteDagVanDeMaand(aangevraagdOp);
  const nodig = rekenparametersVoor(huishouden);
  const gekozen = new Map(nodig.map((naam) => [naam, zonderVervalt(laatsteRij(rijen, naam, dag))]));
  const namen = nodig.filter((naam) => gekozen.get(naam) === null && !PARAMETERS[naam].magOntbreken);
  if (namen.length > 0) return { soort: 'ontbreekt', dag, namen };

  const parameters = Object.fromEntries(gekozen) as unknown as Parameterset;
  const eigen = parameters['eigen drempelbedrag'];
  if (eigen !== null && eigen.waarde > parameters.drempelbedrag.waarde) {
    return { soort: 'eigen drempelbedrag te hoog', dag };
  }
  return { soort: 'compleet', dag, parameters };
}

/** Ook voor de rijen van een bewaarde berekening: die moet precies zo terugkomen (V-I7). */
export function zonderVervalt(rij: Parameterrij): GeldendeRij;
export function zonderVervalt(rij: Parameterrij | null): GeldendeRij | null;
export function zonderVervalt(rij: Parameterrij | null): GeldendeRij | null {
  if (rij === null) return null;
  const { id, naam, waarde, geldtVan, geldtTotEnMet, bron, geregistreerdOp } = rij;
  return { id, naam, waarde, geldtVan, geldtTotEnMet, bron, geregistreerdOp };
}

/** Eén parameter voor een aanvraag van deze dag, ook als er andere ontbreken; null als ze er niet is. */
export function parameterVoor(
  rijen: readonly Parameterrij[],
  naam: Parameternaam,
  aangevraagdOp: Kalenderdatum,
): Parameterrij | null {
  return laatsteRij(rijen, naam, eersteDagVanDeMaand(aangevraagdOp));
}

/**
 * De rijen die gelden voor een aanvraag van vandaag of later, voor de beheerder (R-050 van wmo-melding). Een rij die door een latere registratie helemaal is
 * vervangen, of die voorbij is, valt weg. Op volgorde van naam en begin.
 */
export function geldendeEnKomendeParameters(
  rijen: readonly Parameterrij[],
  vandaag: Kalenderdatum,
): readonly Parameterrij[] {
  const begin = eersteDagVanDeMaand(vandaag);
  // Alleen op deze dagen kan een andere rij gaan tellen.
  const dagen = [begin, ...rijen.flatMap((r) => [r.geldtVan, plusDagen(r.geldtTotEnMet, 1)])].filter((d) => d >= begin);
  return PARAMETERNAMEN.flatMap((naam) => {
    const tellen = new Set(dagen.map((dag) => laatsteRij(rijen, naam, dag)));
    return rijen
      .filter((r) => tellen.has(r))
      .sort((a, b) => a.geldtVan.localeCompare(b.geldtVan) || a.geldtTotEnMet.localeCompare(b.geldtTotEnMet));
  });
}

function laatsteRij(rijen: readonly Parameterrij[], naam: Parameternaam, dag: Kalenderdatum): Parameterrij | null {
  const geldig = rijen
    .filter((r) => r.naam === naam && r.geldtVan <= dag && dag <= r.geldtTotEnMet)
    .sort((a, b) => b.geregistreerdOp.getTime() - a.geregistreerdOp.getTime());
  const [laatste, vorige] = geldig;
  if (laatste === undefined) return null;
  if (vorige?.geregistreerdOp.getTime() === laatste.geregistreerdOp.getTime()) {
    throw new Error(
      `Twee rijen voor ${naam} op ${dag} hebben hetzelfde tijdstip van registratie: ${laatste.id} en ${vorige.id}`,
    );
  }
  if (laatste.vervalt) return null;
  const fout = parameterfout(naam, laatste.waarde);
  if (fout !== null) throw new Error(`Parameterrij ${laatste.id}: ${fout}`);
  return laatste;
}
