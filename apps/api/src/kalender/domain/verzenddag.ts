import { type Kalenderdatum, kalenderdatum } from './kalenderdatum.js';

// De dag waarop een brief met een besluit op de post ging (R-030 in docs/context/wmo-aanvraag/regels.md, R-043 in
// docs/context/jeugd/regels.md). [F] B-007, Awb art. 3:41 lid 1: toezending maakt een besluit bekend. [P] Die dag ligt dus niet
// vóór het vaststellen, en wat nog moet gebeuren, is niet vast te leggen.

export type Verzenddagfout =
  'verzenddag is geen datum' | 'verzenddag in de toekomst' | 'verzenddag voor het vaststellen';

function leesDag(waarde: string): Kalenderdatum | undefined {
  try {
    return kalenderdatum(waarde.trim());
  } catch {
    return undefined;
  }
}

export function toetsVerzenddag(
  invoer: string,
  feiten: {
    /** De dag van vaststellen. */
    readonly dagtekening: Kalenderdatum;
    readonly vandaag: Kalenderdatum;
  },
): { readonly geldig: true; readonly dag: Kalenderdatum } | { readonly geldig: false; readonly fout: Verzenddagfout } {
  const fout = (f: Verzenddagfout) => ({ geldig: false, fout: f }) as const;
  const dag = leesDag(invoer);
  if (dag === undefined) return fout('verzenddag is geen datum');
  if (dag > feiten.vandaag) return fout('verzenddag in de toekomst');
  if (dag < feiten.dagtekening) return fout('verzenddag voor het vaststellen');
  return { geldig: true, dag };
}
