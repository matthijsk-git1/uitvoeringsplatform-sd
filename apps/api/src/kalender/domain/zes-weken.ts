import { eersteWerkdagVanaf, type GeenWerkdag, geenWerkdagVolgensAtw } from './feestdagen.js';
import { type Kalenderdatum, plusDagen } from './kalenderdatum.js';

// Een termijn van zes weken, voor elk domein hetzelfde: het onderzoek (R-001) en het bezwaar (R-030, R-043).
// - Welke wet de zes weken geeft en welke dag dag 0 is, staat bij de regel zelf.
// - [F] B-006, Atw art. 1 lid 1: een einde op een zaterdag, zondag of feestdag schuift naar de eerstvolgende dag die dat niet is.

export const ZES_WEKEN_IN_DAGEN = 42;

export interface TermijnVanZesWeken {
  /** Dag 0 plus 42 dagen, vóór een eventuele verschuiving. */
  readonly zesWekenErna: Kalenderdatum;
  readonly laatsteDag: Kalenderdatum;
  /** Waarom de laatste dag verschoof; null als zes weken erna een werkdag is. */
  readonly verschuiving: { readonly van: Kalenderdatum; readonly reden: GeenWerkdag } | null;
}

/** Buiten de feestdagentabel een fout, geen gok (ADR-0015). */
export function zesWekenVanaf(dagNul: Kalenderdatum): TermijnVanZesWeken {
  const zesWekenErna = plusDagen(dagNul, ZES_WEKEN_IN_DAGEN);
  const reden = geenWerkdagVolgensAtw(zesWekenErna);
  return {
    zesWekenErna,
    laatsteDag: eersteWerkdagVanaf(zesWekenErna),
    verschuiving: reden === null ? null : { van: zesWekenErna, reden },
  };
}
