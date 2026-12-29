import { type Kalenderdatum, plusDagen, plusMaanden } from '../../kalender/domain/kalenderdatum.js';
import { type Parameterinvoer, teHoogDrempelbedrag } from './parameterinvoer.js';
import { eersteDagVanDeMaand, parameterfout, PARAMETERS, type Parameternaam, parameterVoor } from './parameters.js';
import type { Parameterrij } from './parameters.js';

// R-080 van wmo-melding: het beleid van de gemeente voor bijzondere bijstand als één geheel (docs/context/wmo-melding/regels.md; R-064, R-065 en R-066
// van inkomen; ADR-0052, aanvulling 2026-12-29, deel 5; akkoord van Matthijs op 2026-12-29). Eigen productregel [P]. Wat er staat, blijft rijen van
// `parameter` (ADR-0048): nieuw beleid is een rij per naam, en de laatst geregistreerde telt. Vandaag komt binnen als parameter.

/** Bedragen in hele centen, percentages in honderdste procenten, de rest in maanden. */
export interface Beleid {
  readonly vrijgesteldPercentage: number;
  readonly draagkrachtpercentage: number;
  readonly draagkrachtperiode: number;
  readonly drempelbedragToepassen: boolean;
  /** Null: het landelijke bedrag telt. */
  readonly eigenDrempelbedrag: number | null;
  /** Null: het systeem zegt niet of een aanvraag op tijd is (R-064 van inkomen). */
  readonly aanvraagtermijn: number | null;
}

export interface Beleidswens extends Beleid {
  readonly bron: string;
  /** De eerste dag van een maand. */
  readonly ingangsdag: Kalenderdatum;
  /** De laatste dag van een maand. */
  readonly laatsteDag: Kalenderdatum;
}

/** Wat er geldt, met de bronnen erbij: een gemeente kan per waarde een andere bron hebben. */
export interface GeldendBeleid extends Beleid {
  readonly bronnen: readonly string[];
}

export interface Beleidsperiode {
  readonly vanaf: Kalenderdatum;
  readonly totEnMet: Kalenderdatum;
  /** Null: er is geen beleid, en dan rekent het systeem niet. */
  readonly beleid: GeldendBeleid | null;
}

export interface Beleidsgevolgen {
  /** Wat er zonder het voorstel op de ingangsdag geldt. */
  readonly nu: GeldendBeleid | null;
  /** Wat er na de laatste dag geldt. */
  readonly daarna: { readonly vanaf: Kalenderdatum; readonly beleid: GeldendBeleid | null };
}

export type Beleidsfout =
  | 'dag in het verleden'
  | 'periode ongeldig'
  | 'beleid ongeldig'
  | 'bron ongeldig'
  | 'eigen drempelbedrag te hoog'
  | 'niets veranderd';

/** Langer vooruit vastleggen vraagt om vergeten; zonder rij stopt het rekenen, en dat merkt iemand (ADR-0048). */
const MAANDEN_MAX = 60;
const BRON_MAX = 500;

/** Per naam de waarde als getal, of null als er geen is. */
const waarden = (b: Beleid): readonly (readonly [Parameternaam, number | null])[] => [
  ['vrijgesteld percentage', b.vrijgesteldPercentage],
  ['draagkrachtpercentage', b.draagkrachtpercentage],
  ['draagkrachtperiode', b.draagkrachtperiode],
  ['drempelbedrag toepassen', b.drempelbedragToepassen ? 1 : 0],
  ['eigen drempelbedrag', b.eigenDrempelbedrag],
  ['aanvraagtermijn', b.aanvraagtermijn],
];

/** Eén rij per naam. Ook voor wat er niet meer is: zonder die rij blijft een oud eigen drempelbedrag gelden. */
export const beleidsrijen = (wens: Beleidswens): readonly (Parameterinvoer & Pick<Parameterrij, 'vervalt'>)[] =>
  waarden(wens).map(([naam, waarde]) => ({
    naam,
    waarde: waarde ?? 0,
    vervalt: waarde === null,
    geldtVan: wens.ingangsdag,
    geldtTotEnMet: wens.laatsteDag,
    bron: wens.bron.trim(),
  }));

/** Het beleid voor een aanvraag van deze dag, of null als er een verplichte waarde ontbreekt. */
export function beleidOp(rijen: readonly Parameterrij[], dag: Kalenderdatum): GeldendBeleid | null {
  const rij = (naam: Parameternaam) => parameterVoor(rijen, naam, dag);
  const vrijgesteld = rij('vrijgesteld percentage');
  const percentage = rij('draagkrachtpercentage');
  const periode = rij('draagkrachtperiode');
  const toepassen = rij('drempelbedrag toepassen');
  if (vrijgesteld === null || percentage === null || periode === null || toepassen === null) return null;
  const eigen = rij('eigen drempelbedrag');
  const termijn = rij('aanvraagtermijn');
  const gebruikt = [vrijgesteld, percentage, periode, toepassen, eigen, termijn].filter((r) => r !== null);
  return {
    vrijgesteldPercentage: vrijgesteld.waarde,
    draagkrachtpercentage: percentage.waarde,
    draagkrachtperiode: periode.waarde,
    drempelbedragToepassen: toepassen.waarde === 1,
    eigenDrempelbedrag: eigen?.waarde ?? null,
    aanvraagtermijn: termijn?.waarde ?? null,
    bronnen: [...new Set(gebruikt.map((r) => r.bron))],
  };
}

const isVanBeleid = (r: Parameterrij): boolean => PARAMETERS[r.naam].niveau === 'gemeente';

/** Het nummer van de laatste rij van het beleid; 0 zonder. Zo merkt een voorstel dat er intussen iets is gewijzigd. */
export const laatsteBeleidsnummer = (rijen: readonly Parameterrij[]): number =>
  Math.max(0, ...rijen.filter(isVanBeleid).map((r) => Number(r.id)));

const eersteDagVanaf = (dag: Kalenderdatum): Kalenderdatum => {
  const begin = eersteDagVanDeMaand(dag);
  return begin === dag ? dag : plusMaanden(begin, 1);
};

/** De eerste dagen van een maand waarop iets anders kan gaan gelden. */
const grenzen = (rijen: readonly Parameterrij[]): readonly Kalenderdatum[] =>
  rijen
    .filter(isVanBeleid)
    .flatMap((r) => [r.geldtVan, plusDagen(r.geldtTotEnMet, 1)])
    .map(eersteDagVanaf);

const gelijk = (a: GeldendBeleid | null, b: GeldendBeleid | null): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Het beleid vanaf de maand van vandaag, per periode, tot waar het ophoudt. Een gat ertussen staat erin. */
export function beleidsperioden(rijen: readonly Parameterrij[], vandaag: Kalenderdatum): readonly Beleidsperiode[] {
  const begin = eersteDagVanDeMaand(vandaag);
  const dagen = [...new Set([begin, ...grenzen(rijen).filter((d) => d > begin)])].sort();
  const uit: Beleidsperiode[] = [];
  for (const [i, vanaf] of dagen.entries()) {
    const volgende = dagen[i + 1];
    // Na de laatste grens geldt er niets meer: elke rij heeft een einde.
    if (volgende === undefined) break;
    const beleid = beleidOp(rijen, vanaf);
    const vorige = uit.at(-1);
    if (vorige === undefined && beleid === null) continue;
    const totEnMet = plusDagen(volgende, -1);
    if (vorige !== undefined && gelijk(vorige.beleid, beleid)) uit[uit.length - 1] = { ...vorige, totEnMet };
    else uit.push({ vanaf, totEnMet, beleid });
  }
  while (uit.at(-1)?.beleid === null) uit.pop();
  return uit;
}

const heeftGeldigePeriode = ({ ingangsdag, laatsteDag }: Beleidswens): boolean => {
  const erna = plusDagen(laatsteDag, 1);
  return (
    eersteDagVanDeMaand(ingangsdag) === ingangsdag &&
    eersteDagVanDeMaand(erna) === erna &&
    laatsteDag > ingangsdag &&
    erna <= plusMaanden(ingangsdag, MAANDEN_MAX)
  );
};

const heeftGeldigeWaarden = (wens: Beleidswens): boolean =>
  waarden(wens).every(([naam, waarde]) => waarde === null || parameterfout(naam, waarde) === null) &&
  (wens.drempelbedragToepassen || wens.eigenDrempelbedrag === null);

const verandertNiets = (rijen: readonly Parameterrij[], wens: Beleidswens): boolean => {
  const { ingangsdag, laatsteDag, bron, ...beleid } = wens;
  const nieuw: GeldendBeleid = { ...beleid, bronnen: [bron.trim()] };
  const dagen = [ingangsdag, ...grenzen(rijen).filter((d) => d > ingangsdag && d <= laatsteDag)];
  return dagen.every((d) => {
    const nu = beleidOp(rijen, d);
    return (
      nu !== null &&
      waarden(nu).every(([, waarde], i) => waarde === waarden(nieuw)[i]?.[1]) &&
      gelijkeBronnen(nu.bronnen, nieuw.bronnen)
    );
  });
};
const gelijkeBronnen = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((x) => b.includes(x));

/** Waarom dit beleid niet kan, of null. */
export function beleidsfout(
  rijen: readonly Parameterrij[],
  wens: Beleidswens,
  vandaag: Kalenderdatum,
): Beleidsfout | null {
  if (!heeftGeldigePeriode(wens)) return 'periode ongeldig';
  if (wens.ingangsdag < vandaag) return 'dag in het verleden';
  if (!heeftGeldigeWaarden(wens)) return 'beleid ongeldig';
  const bron = wens.bron.trim();
  if (bron.length === 0 || bron.length > BRON_MAX) return 'bron ongeldig';
  if (wens.eigenDrempelbedrag !== null && teHoogDrempelbedrag(rijen, beleidsrijen(wens)).length > 0) {
    return 'eigen drempelbedrag te hoog';
  }
  return verandertNiets(rijen, wens) ? 'niets veranderd' : null;
}

/** Oud naast nieuw, en wat er na de laatste dag geldt (GC-281). */
export function beleidsgevolgen(rijen: readonly Parameterrij[], wens: Beleidswens): Beleidsgevolgen {
  const vanaf = plusDagen(wens.laatsteDag, 1);
  return { nu: beleidOp(rijen, wens.ingangsdag), daarna: { vanaf, beleid: beleidOp(rijen, vanaf) } };
}
