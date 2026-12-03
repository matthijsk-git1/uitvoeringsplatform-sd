import { BuitenFeestdagentabel } from '../domain/feestdagen.js';
import { type Kalenderdatum, jaar, kalenderdatum } from '../domain/kalenderdatum.js';
import { bepaalOnderzoekstermijn } from '../domain/onderzoekstermijn.js';
import type { Status } from '../domain/status.js';
import { bepaalTermijnstatus, type Termijnstatus } from '../domain/termijnstatus.js';
import { sorteerWerkvoorraad } from '../domain/werkvoorraad-volgorde.js';
import type { MeldingGegevens } from './poorten.js';

/** Een melding zoals de consulent hem ziet: R-001 (termijn), R-002 (termijnstatus) en R-004 (status). */
export interface WerkvoorraadRegel {
  readonly id: string;
  readonly meldingsdatum: Kalenderdatum;
  readonly status: Status;
  /** null als de feestdagentabel het jaar niet dekt (ADR-0015). */
  readonly einddatum: Kalenderdatum | null;
  readonly termijnstatus: Termijnstatus | null;
  readonly resterendeDagen: number | null;
  readonly uitleg: string;
}

/**
 * Vaste velden van een regel in de werkvoorraad van de consulent (ADR-0024 P6, aanvulling 2026-12-03). `regelVoor`
 * kiest ze zelf uit de melding; een test bewaakt dat er geen veld bij komt.
 */
export const WERKVOORRAAD_VELDEN = [
  'id',
  'meldingsdatum',
  'status',
  'einddatum',
  'termijnstatus',
  'resterendeDagen',
  'uitleg',
] as const satisfies readonly (keyof WerkvoorraadRegel)[];

export function regelVoor(melding: MeldingGegevens, peildatum: Kalenderdatum): WerkvoorraadRegel {
  const meldingsdatum = kalenderdatum(melding.meldingsdatum);
  try {
    const termijn = bepaalOnderzoekstermijn(meldingsdatum);
    const status = bepaalTermijnstatus(termijn.einddatum, peildatum);
    return {
      id: melding.id,
      meldingsdatum,
      status: melding.status,
      einddatum: termijn.einddatum,
      termijnstatus: status.status,
      resterendeDagen: status.resterendeDagen,
      uitleg: termijn.uitleg,
    };
  } catch (fout) {
    if (!(fout instanceof BuitenFeestdagentabel)) throw fout;
    return {
      id: melding.id,
      meldingsdatum,
      status: melding.status,
      einddatum: null,
      termijnstatus: null,
      resterendeDagen: null,
      uitleg: `De einddatum is nog niet te bepalen: de feestdagentabel dekt ${jaar(fout.datum)} niet volledig.`,
    };
  }
}

/** R-003 voor meldingen met een einddatum; meldingen zonder einddatum onderaan (ADR-0015). */
export function sorteer<T extends WerkvoorraadRegel>(regels: readonly T[]): T[] {
  const metEinde = regels.filter((r): r is T & { einddatum: Kalenderdatum } => r.einddatum !== null);
  const zonderEinde = regels.filter((r) => r.einddatum === null);
  return [
    ...sorteerWerkvoorraad(metEinde),
    ...[...zonderEinde].sort((a, b) =>
      a.meldingsdatum < b.meldingsdatum ? -1 : a.meldingsdatum > b.meldingsdatum ? 1 : a.id < b.id ? -1 : 1,
    ),
  ];
}
