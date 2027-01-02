import type { GemeenteId } from '../gemeente/gemeente.js';
import { log, type Log } from '../log/log.js';
import { Gemeenteronde } from '../wachtrij/gemeenteronde.js';
import type { VerzoekenVerwerken } from './application/verzoeken-verwerken.js';

/** [P] Elke minuut, zoals de ketenverzender: een verzoek is binnen twee minuten een zaak. */
const STANDAARD_SECONDEN = 60;

/** `JEUGDVERZOEKEN_INTERVAL_SECONDEN`, minstens 1. */
export function leesVerzoekeninterval(omgeving: NodeJS.ProcessEnv): number {
  const waarde = omgeving.JEUGDVERZOEKEN_INTERVAL_SECONDEN;
  if (waarde === undefined || waarde === '') return STANDAARD_SECONDEN;
  if (!/^[1-9]\d{0,4}$/.test(waarde)) {
    throw new Error('JEUGDVERZOEKEN_INTERVAL_SECONDEN moet een geheel getal van 1 tot en met 99999 zijn');
  }
  return Number(waarde);
}

/** De ronde die van ontvangen verzoeken zaken maakt (R-110; ADR-0058), in het proces van de API. */
export class Verzoekenronde extends Gemeenteronde {
  constructor(
    gemeenten: readonly GemeenteId[],
    private readonly verwerken: Pick<VerzoekenVerwerken, 'ronde'>,
    intervalSeconden: number,
    private readonly logboek: Log = log,
  ) {
    super(gemeenten, intervalSeconden * 1000);
  }

  /** In de log aantallen en interne ID's, nooit iets uit een bericht. */
  protected override async inGemeente(gemeente: GemeenteId): Promise<void> {
    try {
      const { zaken, zonderZaak, mislukt } = await this.verwerken.ronde(gemeente);
      if (zaken + zonderZaak > 0) {
        this.logboek.info(gemeente, `verzoeken verwerkt (zaken ${zaken}, zonder zaak ${zonderZaak})`);
      }
      for (const { bericht, fout } of mislukt) {
        this.logboek.fout(gemeente, `verwerken van verzoek ${bericht} mislukt`, fout);
      }
    } catch (fout) {
      this.logboek.fout(gemeente, 'ronde langs ontvangen verzoeken mislukt', fout);
    }
  }
}
