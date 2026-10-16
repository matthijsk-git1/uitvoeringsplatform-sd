import { BuitenFeestdagentabel } from '../domain/feestdagen.js';
import { type Kalenderdatum, jaar, kalenderdatum } from '../domain/kalenderdatum.js';
import { bepaalOnderzoekstermijn } from '../domain/onderzoekstermijn.js';
import { bepaalTermijnstatus, type Termijnstatus } from '../domain/termijnstatus.js';
import { sorteerWerkvoorraad } from '../domain/werkvoorraad-volgorde.js';
import type { MeldingGegevens } from './poorten.js';

/** Een melding zoals de consulent hem ziet: R-001 (termijn) en R-002 (status) toegepast. */
export interface WerkvoorraadRegel {
  readonly id: string;
  readonly meldingsdatum: Kalenderdatum;
  /** null als de feestdagentabel het jaar niet dekt (ADR-0015). */
  readonly einddatum: Kalenderdatum | null;
  readonly termijnstatus: Termijnstatus | null;
  readonly resterendeDagen: number | null;
  readonly uitleg: string;
}

export function regelVoor(melding: MeldingGegevens, peildatum: Kalenderdatum): WerkvoorraadRegel {
  const meldingsdatum = kalenderdatum(melding.meldingsdatum);
  try {
    const termijn = bepaalOnderzoekstermijn(meldingsdatum);
    const status = bepaalTermijnstatus(termijn.einddatum, peildatum);
    return {
      id: melding.id,
      meldingsdatum,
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
      einddatum: null,
      termijnstatus: null,
      resterendeDagen: null,
      uitleg: `De einddatum is nog niet te bepalen: de feestdagentabel dekt ${jaar(fout.datum)} niet volledig.`,
    };
  }
}

/** R-003 voor meldingen met een einddatum; meldingen zonder einddatum onderaan (ADR-0015). */
export function sorteer(regels: readonly WerkvoorraadRegel[]): WerkvoorraadRegel[] {
  const metEinde = regels.filter((r): r is WerkvoorraadRegel & { einddatum: Kalenderdatum } => r.einddatum !== null);
  const zonderEinde = regels.filter((r) => r.einddatum === null);
  return [
    ...sorteerWerkvoorraad(metEinde),
    ...[...zonderEinde].sort((a, b) => (a.meldingsdatum < b.meldingsdatum ? -1 : a.meldingsdatum > b.meldingsdatum ? 1 : a.id < b.id ? -1 : 1)),
  ];
}
