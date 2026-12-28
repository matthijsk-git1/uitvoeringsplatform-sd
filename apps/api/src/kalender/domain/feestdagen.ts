import { type Kalenderdatum, jaar, kalenderdatum, plusDagen, weekdag } from './kalenderdatum.js';

// Feestdagen voor de Algemene termijnenwet (R-001, besluit B2). Gelijk aan de tabel in
// docs/context/wmo-melding/feestdagen.md; een test bewaakt dat. Wijzig tabel en code samen.
// Bronnen: B-006 (Atw art. 3), B-009 (gelijkgestelde dagen), B-017 (Rijksoverheid, datums
// 2026 en 2027), B-018 (Koningsdag). 2028: de dagen die van Pasen afhangen uit B-053 (de algemeen verbindend
// verklaarde cao in Stcrt. 2026, 27574) en Hemelvaartsdag ook uit B-054 (examenrooster 2028), zolang B-017 2028 niet
// noemt (optie B, Matthijs 2026-12-06; R-001). De code rekent Pasen niet uit.

export interface Feestdag {
  readonly naam: string;
  readonly bronnen: readonly string[];
}

/** Alleen deze jaren zijn volledig gedekt; daarbuiten wordt niet gegokt. */
export const GEDEKTE_JAREN: readonly number[] = [2026, 2027, 2028];

const ATW_RIJKSOVERHEID = ['B-006', 'B-017'] as const;
const KONINGSDAG = ['B-006', 'B-017', 'B-018'] as const;
const GELIJKGESTELD = ['B-009'] as const;
const ATW = ['B-006'] as const;
const KONINGSDAG_2028 = ['B-006', 'B-018'] as const;
const ATW_CAO = ['B-006', 'B-053'] as const;
const ATW_CAO_EXAMENROOSTER = ['B-006', 'B-053', 'B-054'] as const;

const tabel: readonly [string, string, readonly string[]][] = [
  ['2026-01-01', 'Nieuwjaarsdag', ATW_RIJKSOVERHEID],
  ['2026-01-02', 'Gelijkgesteld', GELIJKGESTELD],
  ['2026-04-03', 'Goede Vrijdag', ATW_RIJKSOVERHEID],
  ['2026-04-06', 'Tweede Paasdag', ATW_RIJKSOVERHEID],
  ['2026-04-27', 'Koningsdag', KONINGSDAG],
  ['2026-05-05', '5 mei', ATW_RIJKSOVERHEID],
  ['2026-05-14', 'Hemelvaartsdag', ATW_RIJKSOVERHEID],
  ['2026-05-15', 'Gelijkgesteld', GELIJKGESTELD],
  ['2026-05-25', 'Tweede Pinksterdag', ATW_RIJKSOVERHEID],
  ['2026-12-25', 'Eerste Kerstdag', ATW_RIJKSOVERHEID],
  ['2026-12-26', 'Tweede Kerstdag', ATW_RIJKSOVERHEID],
  ['2027-01-01', 'Nieuwjaarsdag', ATW_RIJKSOVERHEID],
  ['2027-03-26', 'Goede Vrijdag', ATW_RIJKSOVERHEID],
  ['2027-03-29', 'Tweede Paasdag', ATW_RIJKSOVERHEID],
  ['2027-04-27', 'Koningsdag', KONINGSDAG],
  ['2027-05-05', '5 mei', ATW_RIJKSOVERHEID],
  ['2027-05-06', 'Hemelvaartsdag', ATW_RIJKSOVERHEID],
  ['2027-05-07', 'Gelijkgesteld', GELIJKGESTELD],
  ['2027-05-17', 'Tweede Pinksterdag', ATW_RIJKSOVERHEID],
  ['2027-12-25', 'Eerste Kerstdag', ATW_RIJKSOVERHEID],
  ['2027-12-26', 'Tweede Kerstdag', ATW_RIJKSOVERHEID],
  ['2028-01-01', 'Nieuwjaarsdag', ATW],
  ['2028-04-14', 'Goede Vrijdag', ATW_CAO],
  ['2028-04-17', 'Tweede Paasdag', ATW_CAO],
  ['2028-04-27', 'Koningsdag', KONINGSDAG_2028],
  ['2028-04-28', 'Gelijkgesteld', GELIJKGESTELD],
  ['2028-05-05', '5 mei', ATW],
  ['2028-05-25', 'Hemelvaartsdag', ATW_CAO_EXAMENROOSTER],
  ['2028-05-26', 'Gelijkgesteld', GELIJKGESTELD],
  ['2028-06-05', 'Tweede Pinksterdag', ATW_CAO],
  ['2028-12-25', 'Eerste Kerstdag', ATW],
  ['2028-12-26', 'Tweede Kerstdag', ATW],
];

export const FEESTDAGEN: ReadonlyMap<Kalenderdatum, Feestdag> = new Map(
  tabel.map(([datum, naam, bronnen]) => [kalenderdatum(datum), { naam, bronnen }]),
);

export class BuitenFeestdagentabel extends Error {
  constructor(readonly datum: Kalenderdatum) {
    super(
      `De feestdagentabel dekt ${jaar(datum)} niet volledig (datum ${datum}); ` +
        'zie docs/context/wmo-melding/feestdagen.md. Er wordt geen einddatum gegokt.',
    );
    this.name = 'BuitenFeestdagentabel';
  }
}

/**
 * Rekent een termijn uit om te tonen; dekt de tabel het jaar niet, dan is de uitkomst wat `anders` geeft: een
 * onbekende termijn, geen gegokte datum (ADR-0015, aanvulling 2026-12-22). Alleen voor lezen. Wat de inwoner een datum
 * meedeelt of een termijn vastlegt, roept de regel zelf aan en laat de fout door.
 */
export function binnenDeTabel<T, A>(bereken: () => T, anders: (fout: BuitenFeestdagentabel) => A): T | A {
  try {
    return bereken();
  } catch (fout) {
    if (!(fout instanceof BuitenFeestdagentabel)) throw fout;
    return anders(fout);
  }
}

/** Waarom een einddatum onbekend is, voor de medewerker. */
export const uitlegBuitenDeTabel = (fout: BuitenFeestdagentabel): string =>
  `De einddatum is nog niet te bepalen: de feestdagentabel dekt ${jaar(fout.datum)} niet volledig.`;

export type GeenWerkdag = { soort: 'zaterdag' } | { soort: 'zondag' } | { soort: 'feestdag'; naam: string };

/** Waarom deze dag voor de Atw geen werkdag is, of null als het een gewone werkdag is. */
export function geenWerkdagVolgensAtw(datum: Kalenderdatum): GeenWerkdag | null {
  if (!GEDEKTE_JAREN.includes(jaar(datum))) {
    throw new BuitenFeestdagentabel(datum);
  }
  const dag = weekdag(datum);
  if (dag === 'zaterdag' || dag === 'zondag') {
    return { soort: dag };
  }
  const feestdag = FEESTDAGEN.get(datum);
  return feestdag ? { soort: 'feestdag', naam: feestdag.naam } : null;
}

/** Atw art. 1 lid 1: de datum zelf, of de eerstvolgende dag die geen zaterdag, zondag of feestdag is. */
export function eersteWerkdagVanaf(datum: Kalenderdatum): Kalenderdatum {
  let dag = datum;
  while (geenWerkdagVolgensAtw(dag) !== null) {
    dag = plusDagen(dag, 1);
  }
  return dag;
}
