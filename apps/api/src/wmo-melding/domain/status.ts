// R-004 Status van een melding (docs/context/wmo-melding/regels.md).
// Eigen productregel [P], geen wettelijke regel: de Wmo regelt geen statussen, alleen het
// onderzoek binnen zes weken (B-001, art. 2.3.2 lid 1). Besluiten S1 t/m S5 in
// docs/context/wmo-melding/besluiten-statusmodel.md. De status verandert de termijn niet.

export const STATUSSEN = ['nieuw', 'in behandeling', 'afgerond'] as const;

export type Status = (typeof STATUSSEN)[number];

export function parseStatus(waarde: string): Status {
  const status = STATUSSEN.find((s) => s === waarde);
  if (status === undefined) throw new Error(`Onbekende status: ${JSON.stringify(waarde)}`);
  return status;
}

/** De werkvoorraad bevat de meldingen die nog niet zijn afgerond (woordenlijst; S2). */
export function inWerkvoorraad(status: Status): boolean {
  return status !== 'afgerond';
}

export interface OppakkenUitkomst {
  readonly regel: 'R-004';
  /** opgepakt: status gewijzigd; ongewijzigd: was al in behandeling (S4); geweigerd: kan niet. */
  readonly uitkomst: 'opgepakt' | 'ongewijzigd' | 'geweigerd';
  /** De status na het oppakken. */
  readonly status: Status;
  readonly uitleg: string;
}

/** Oppakken: nieuw -> in behandeling (S3). Wie mag oppakken, regelt de applicatielaag. */
export function pakOp(status: Status): OppakkenUitkomst {
  switch (status) {
    case 'nieuw':
      return {
        regel: 'R-004',
        uitkomst: 'opgepakt',
        status: 'in behandeling',
        uitleg: 'De melding is opgepakt en staat nu in behandeling.',
      };
    case 'in behandeling':
      return { regel: 'R-004', uitkomst: 'ongewijzigd', status, uitleg: 'De melding staat al in behandeling.' };
    case 'afgerond':
      return {
        regel: 'R-004',
        uitkomst: 'geweigerd',
        status,
        uitleg: 'De melding is afgerond en kan niet meer worden opgepakt.',
      };
  }
}
