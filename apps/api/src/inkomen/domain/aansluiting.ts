import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, plusMaanden } from '../../kalender/domain/kalenderdatum.js';
import { type Betaalstand, betaalstandVan, type Systeemstand } from './betaling.js';
import { type Centen, som } from './centen.js';

// R-069 De aansluiting met het financiële systeem (docs/context/inkomen/regels.md; ADR-0049): per dag en per maand hoeveel betalingen er zijn vrijgegeven, aangenomen,
// uitgevoerd en teruggeboekt, en hun totaal [P] (F4). Zonder naam, rekeningnummer of kenmerk. Een dag is de Nederlandse dag waarop dit systeem het vastlegde of hoorde.

/** Wat er met één opdracht gebeurde. */
export interface Betaalverloop {
  readonly bedrag: Centen;
  /** De vrijgave voor het rekeningnummer van nu; een vrijgave die verviel, telt niet. ISO-tijdstip. */
  readonly vrijgegevenOp: string | null;
  /** Hoe vaak ze is aangeboden. */
  readonly pogingen: number;
  /** Op volgorde, zonder `niet bekend`. */
  readonly antwoorden: readonly { readonly stand: Systeemstand; readonly ontvangenOp: string }[];
  /** De dag waarop de gemeente buiten het systeem betaalde, of null. */
  readonly betaaldOp: Kalenderdatum | null;
}

export interface Aantal {
  readonly aantal: number;
  readonly totaal: Centen;
}

export const AANSLUITKOLOMMEN = ['vrijgegeven', 'aangenomen', 'uitgevoerd', 'teruggeboekt'] as const;
type Aansluitkolom = (typeof AANSLUITKOLOMMEN)[number];
export type Aansluitregel = Readonly<Record<Aansluitkolom, Aantal>>;

export interface Aansluiting {
  /** Alleen dagen waarop er iets was, op volgorde. */
  readonly dagen: readonly (Aansluitregel & { readonly dag: Kalenderdatum })[];
  readonly totaal: Aansluitregel;
  /** Waar het verschil zit: wat deze maand is vrijgegeven en nu niet is uitgevoerd, per stand. */
  readonly verschil: readonly (Aantal & { readonly stand: Betaalstand })[];
  /** Zonder bewijs uit het financiële systeem; telt daarom nergens in mee (F8). */
  readonly buitenHetSysteem: Aantal;
}

const VERSCHILSTANDEN = [
  'vrijgegeven',
  'onbekend',
  'aangenomen',
  'geweigerd',
  'teruggeboekt',
  'buiten het systeem betaald',
] as const satisfies readonly Betaalstand[];

const tel = (betalingen: readonly { readonly bedrag: Centen }[]): Aantal => ({
  aantal: betalingen.length,
  totaal: som(betalingen.map(({ bedrag }) => bedrag)),
});

const standNu = ({ pogingen, antwoorden, betaaldOp }: Betaalverloop): Betaalstand =>
  betaalstandVan({
    vrijgegeven: true,
    pogingen: { length: pogingen },
    systeemstand: antwoorden.at(-1)?.stand ?? null,
    afhandeling: betaaldOp === null ? null : { betaaldOp },
  });

/** `maand` is de eerste dag. In `verlopen` staat ten minste elke opdracht waar die maand iets mee gebeurde. */
export function aansluitingVan(maand: Kalenderdatum, verlopen: readonly Betaalverloop[]): Aansluiting {
  const daarna = plusMaanden(maand, 1);
  const inDeMaand = (dag: Kalenderdatum) => dag >= maand && dag < daarna;
  const gebeurd = verlopen.flatMap(({ bedrag, vrijgegevenOp, antwoorden }) =>
    [
      ...(vrijgegevenOp === null ? [] : [{ wat: 'vrijgegeven', op: vrijgegevenOp }]),
      ...antwoorden.map(({ stand, ontvangenOp }) => ({ wat: stand, op: ontvangenOp })),
    ]
      .map(({ wat, op }) => ({ wat, dag: dagInNederland(op), bedrag }))
      .filter(({ dag }) => inDeMaand(dag)),
  );
  const regel = (van: typeof gebeurd): Aansluitregel => {
    const kolom = (naam: Aansluitkolom) => tel(van.filter(({ wat }) => wat === naam));
    return {
      vrijgegeven: kolom('vrijgegeven'),
      aangenomen: kolom('aangenomen'),
      uitgevoerd: kolom('uitgevoerd'),
      teruggeboekt: kolom('teruggeboekt'),
    };
  };
  const geteld = gebeurd.filter(({ wat }) => (AANSLUITKOLOMMEN as readonly string[]).includes(wat));
  const vrijgegeven = verlopen.filter((v) => v.vrijgegevenOp !== null && inDeMaand(dagInNederland(v.vrijgegevenOp)));
  return {
    dagen: [...new Set(geteld.map(({ dag }) => dag))]
      .sort()
      .map((dag) => ({ dag, ...regel(geteld.filter((g) => g.dag === dag)) })),
    totaal: regel(geteld),
    verschil: VERSCHILSTANDEN.map((stand) => ({
      stand,
      ...tel(vrijgegeven.filter((v) => standNu(v) === stand)),
    })).filter(({ aantal }) => aantal > 0),
    buitenHetSysteem: tel(verlopen.filter(({ betaaldOp }) => betaaldOp !== null && inDeMaand(betaaldOp))),
  };
}
