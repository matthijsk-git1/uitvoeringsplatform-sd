import type { GemeenteId } from '../gemeente/gemeente.js';
import { log, type Log } from '../log/log.js';
import type { MeldingVerdelen } from './application/melding-verdelen.js';

/**
 * Verdelen na ontvangst, in een eigen transactie (ADR-0027): mislukt het, dan blijft de melding staan.
 * In de log de gemeente, het ID en de naam van de fout (ADR-0003); nooit de hulpvraag, een persoonsgegeven of de
 * melding van de fout.
 */
export const verdeelNaOntvangst =
  (verdelen: MeldingVerdelen, logboek: Log = log) =>
  async (gemeente: GemeenteId, id: string): Promise<void> => {
    try {
      await verdelen.verdeel(gemeente, id);
    } catch (fout) {
      logboek.fout(gemeente, `verdelen van melding ${id} mislukt`, fout);
    }
  };
