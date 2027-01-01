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

/**
 * Zoals een zaak zich toont. `gesloten` (R-092 van wmo-aanvraag) is geen status van de melding maar afgeleid: de bewaarde status blijft staan,
 * en na het heropenen telt ze weer.
 */
export type Toonstatus = Status | 'gesloten';

export const toonstatus = (melding: { readonly status: Status; readonly gesloten?: boolean }): Toonstatus =>
  melding.gesloten === true ? 'gesloten' : melding.status;

/** Is er aan de zaak zelf niets meer te doen? Dan loopt er ook geen termijn. */
export const isKlaar = (status: Toonstatus): status is 'afgerond' | 'gesloten' =>
  status === 'afgerond' || status === 'gesloten';

/** De werkvoorraad bevat de meldingen die nog niet zijn afgerond (woordenlijst; S2) of gesloten. */
export function inWerkvoorraad(status: Toonstatus): boolean {
  return !isKlaar(status);
}

/**
 * [P] ADR-0038, optie 6A (besloten 2026-12-10): een open taak telt, ook bij een afgeronde melding. De teamwerkvoorraad
 * toont daarom ook een afgeronde melding zolang ze een open taak heeft, zodat de teamleider haar kan herverdelen en de
 * taak een eigenaar houdt (R-010; R-032 van wmo-aanvraag). De eigen werkvoorraad van de consulent niet: die ziet de
 * taak in mijn taken.
 */
export function inTeamwerkvoorraad(status: Toonstatus, heeftOpenTaak: boolean): boolean {
  return inWerkvoorraad(status) || heeftOpenTaak;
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
export function pakOp(status: Status, gesloten = false): OppakkenUitkomst {
  if (gesloten) {
    return {
      regel: 'R-004',
      uitkomst: 'geweigerd',
      status,
      uitleg: 'De zaak is gesloten en kan pas na het heropenen worden opgepakt.',
    };
  }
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
