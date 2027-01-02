import { type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Centen } from './centen.js';
import type { Leefvorm } from './route.js';

// R-060, R-065 en R-070 De feiten bij een aanvraag, met twee data (docs/context/inkomen/regels.md; ADR-0047, optie 3A en de aanvulling van 2026-12-26).
// Eigen productregels [P]:
// - `geldtVanaf` is de dag waarop iets waar werd, `bekendOp` de dag waarop de gemeente het wist. Zo is later te zeggen wat er bij een besluit bekend was.
// - Een verandering is een nieuw feit met een nieuwe `geldtVanaf`. Een correctie wijst het feit aan dat ze vervangt.
// - B-020 art. 5 lid 1 onder c [F]: bij vermogen staat er alleen een bedrag als het boven de getoonde grens ligt.
// - `toestemming partner`: of de partner met de aanvraag instemt (R-098; ADR-0056, optie 2A; B-073 art. 43 lid 2 [F]). Het laatste antwoord geldt.
// - `teruggave` en `toevoeging ingetrokken` komen pas na een toekenning (R-070). Bij een teruggave staat wie betaalde en welk stuk dat laat zien. Waarom de
//   toevoeging is ingetrokken staat er ook bij, want het gevolg verschilt (B-077 art. 33, 34a en 34g [F]).

/** Wie de te veel betaalde eigen bijdrage teruggaf (B-095 [F]; de advocaat: U2). */
export const TERUGBETALERS = ['Raad', 'advocaat'] as const;
export type Terugbetaler = (typeof TERUGBETALERS)[number];

/** Waarom de Raad de toevoeging introk, of waarom ze verviel (B-077 art. 33, 34a en 34g [F]). */
export const INTREKKINGSREDENEN = [
  'geldelijk resultaat van de zaak',
  'onjuiste gegevens',
  'eigen bijdrage niet betaald',
  'ander inkomen in het peiljaar',
] as const;
export type Intrekkingsreden = (typeof INTREKKINGSREDENEN)[number];

/** Het antwoord van de partner op de vraag of die met de aanvraag instemt. */
export const TOESTEMMINGEN = ['ja', 'nee'] as const;
export type Toestemming = (typeof TOESTEMMINGEN)[number];

export type Feitwaarde =
  | { readonly soort: 'eigen bijdrage'; readonly bedrag: Centen }
  /** Netto per maand, met vakantietoeslag (U3). Wisselt het sterk, dan is het bedrag het gemiddelde van drie maanden, en is `geldtVanaf` de eerste. */
  | { readonly soort: 'inkomen'; readonly bedrag: Centen; readonly overDrieMaanden?: true | undefined }
  | { readonly soort: 'vermogen'; readonly getoondeGrens: Centen; readonly bedrag: Centen | null }
  | { readonly soort: 'leefvorm'; readonly leefvorm: Leefvorm }
  /** `geldtVanaf` is de dag waarop de partner het antwoord gaf. */
  | { readonly soort: 'toestemming partner'; readonly toestemming: Toestemming }
  /** `geldtVanaf` is de dag waarop de inwoner het geld kreeg. `stuk` is vrije tekst over een inwoner: nooit loggen. */
  | {
      readonly soort: 'teruggave';
      readonly bedrag: Centen;
      readonly betaaldDoor: Terugbetaler;
      readonly stuk: string;
    }
  | { readonly soort: 'toevoeging ingetrokken'; readonly reden: Intrekkingsreden };

export type Feitsoort = Feitwaarde['soort'];

export type Inkomensfeit = Feitwaarde & {
  /** Het volgnummer binnen de aanvraag. */
  readonly volgnummer: number;
  readonly geldtVanaf: Kalenderdatum;
  readonly bekendOp: Kalenderdatum;
  /** Bij een correctie: het volgnummer van het feit dat niet klopte. */
  readonly vervangt: number | null;
};

/** Wat er op `dag` gold, voor zover op `bekend` bekend; null als er dan niets over bekend was. */
export function geldendFeit<S extends Feitsoort>(
  feiten: readonly Inkomensfeit[],
  soort: S,
  dag: Kalenderdatum,
  bekend: Kalenderdatum,
): Extract<Inkomensfeit, { soort: S }> | null {
  const toenBekend = feiten.filter(
    (f): f is Extract<Inkomensfeit, { soort: S }> => f.soort === soort && f.bekendOp <= bekend,
  );
  const vervangen = new Set(toenBekend.map((f) => f.vervangt));
  return toenBekend
    .filter((f) => !vervangen.has(f.volgnummer) && f.geldtVanaf <= dag)
    .reduce<Extract<Inkomensfeit, { soort: S }> | null>(
      (laatste, f) =>
        laatste === null ||
        f.geldtVanaf > laatste.geldtVanaf ||
        (f.geldtVanaf === laatste.geldtVanaf && f.volgnummer > laatste.volgnummer)
          ? f
          : laatste,
      null,
    );
}

/** Van wie een feit of een rekeningnummer komt. `op papier`: de inwoner gaf het zelf op, en een medewerker nam het over uit de brief (R-097). `partner`: alleen
 * voor de eigen toestemming, in het portaal (R-098). */
export const FEITHERKOMSTEN = ['inwoner', 'op papier', 'medewerker', 'partner'] as const;
export type Feitherkomst = (typeof FEITHERKOMSTEN)[number];

/** Een feit zoals het in de zaak staat: ook van wie het komt, en wanneer het is vastgelegd. */
export type VastgelegdFeit = Inkomensfeit & {
  readonly herkomst: Feitherkomst;
  /** ISO-tijdstip. */
  readonly vastgelegdOp: string;
};

/**
 * De feiten waar de beoordeling van deze aanvraag op rust, voor zover vandaag bekend. Inkomen, vermogen en leefvorm tellen zoals ze waren op de dag van
 * aanvraag (R-065). De eigen bijdrage kan van later zijn: aanvragen vóór het besluit van de Raad mag (V-I25). De toestemming van de partner ook.
 */
export function feitenVoorDeBeoordeling(
  feiten: readonly Inkomensfeit[],
  aangevraagdOp: Kalenderdatum,
  vandaag: Kalenderdatum,
) {
  return {
    'eigen bijdrage': geldendFeit(feiten, 'eigen bijdrage', vandaag, vandaag),
    inkomen: geldendFeit(feiten, 'inkomen', aangevraagdOp, vandaag),
    vermogen: geldendFeit(feiten, 'vermogen', aangevraagdOp, vandaag),
    leefvorm: geldendFeit(feiten, 'leefvorm', aangevraagdOp, vandaag),
    'toestemming partner': geldendFeit(feiten, 'toestemming partner', vandaag, vandaag),
  };
}

/** [P] Een grens tegen misbruik. */
export const MAX_STUK = 500;

export type Feitfout =
  | 'datum in de toekomst'
  | 'geen bedrag'
  | 'geen stuk'
  | 'stuk te lang'
  | 'bekend op in de toekomst'
  | 'correctie van een onbekend feit'
  | 'feit is al vervangen'
  | 'inkomen niet vanaf de eerste dag van een maand';

/** Waarom een nieuw feit niet bij de aanvraag kan, of null. */
export function feitfout(
  feiten: readonly Inkomensfeit[],
  nieuw: Feitwaarde & Pick<Inkomensfeit, 'geldtVanaf' | 'bekendOp' | 'vervangt'>,
  vandaag: Kalenderdatum,
): Feitfout | null {
  if (nieuw.bekendOp > vandaag) return 'bekend op in de toekomst';
  // Een inkomen gaat over hele maanden (R-065).
  if (nieuw.soort === 'inkomen' && !nieuw.geldtVanaf.endsWith('-01')) {
    return 'inkomen niet vanaf de eerste dag van een maand';
  }
  if (
    ['teruggave', 'toevoeging ingetrokken', 'toestemming partner'].includes(nieuw.soort) &&
    nieuw.geldtVanaf > vandaag
  ) {
    return 'datum in de toekomst';
  }
  if (nieuw.soort === 'teruggave') {
    // Een correctie naar nul zegt dat de teruggave er niet was.
    if (nieuw.bedrag === 0 && nieuw.vervangt === null) return 'geen bedrag';
    if (nieuw.stuk.trim() === '') return 'geen stuk';
    if (nieuw.stuk.length > MAX_STUK) return 'stuk te lang';
  }
  if (nieuw.vervangt === null) return null;
  const oud = feiten.find((f) => f.volgnummer === nieuw.vervangt);
  if (oud === undefined || oud.soort !== nieuw.soort) return 'correctie van een onbekend feit';
  return feiten.some((f) => f.vervangt === nieuw.vervangt) ? 'feit is al vervangen' : null;
}
