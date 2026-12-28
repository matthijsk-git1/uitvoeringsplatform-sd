import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Rondeverslag } from './verzendproces.js';

// Eén ronde voor één gemeente langs elk domein met berichtenverkeer (ADR-0044, optie 2A): de domeinen na elkaar, elk met de eigen
// wachtrij.

export interface Domeinverzender {
  ronde(gemeente: GemeenteId, nu: string, naElkBericht?: () => Promise<void>): Promise<Rondeverslag>;
}

/**
 * De optelsom over de domeinen. Een fout bij het ene domein houdt de berichten van het andere niet tegen; de ronde faalt
 * daarna alsnog, met de eerste fout.
 */
export async function rondeLangsDomeinen(
  verzenders: readonly Domeinverzender[],
  gemeente: GemeenteId,
  nu: string,
  naElkBericht: () => Promise<void> = async () => {},
): Promise<Rondeverslag> {
  const verslagen: Rondeverslag[] = [];
  const fouten: unknown[] = [];
  for (const verzender of verzenders) {
    try {
      verslagen.push(await verzender.ronde(gemeente, nu, naElkBericht));
    } catch (fout) {
      fouten.push(fout);
    }
  }
  if (fouten.length > 0) throw fouten[0];
  const som = (veld: Exclude<keyof Rondeverslag, 'geweigerdeRetourberichten' | 'onverwacht'>) =>
    verslagen.reduce((totaal, verslag) => totaal + verslag[veld], 0);
  return {
    aangenomen: som('aangenomen'),
    transportfouten: som('transportfouten'),
    goedgekeurd: som('goedgekeurd'),
    afgekeurd: som('afgekeurd'),
    uitgebleven: som('uitgebleven'),
    nietVerzonden: som('nietVerzonden'),
    tegengehouden: som('tegengehouden'),
    geweigerdeRetourberichten: verslagen.flatMap((verslag) => verslag.geweigerdeRetourberichten),
    onverwacht: verslagen.flatMap((verslag) => verslag.onverwacht),
  };
}
