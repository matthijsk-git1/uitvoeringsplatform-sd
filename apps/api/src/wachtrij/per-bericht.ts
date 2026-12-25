import { DatabaseOnbereikbaar } from '../gemeente/gemeente-databases.js';

// Een ronde langs een wachtrij, elk bericht los van de andere (AUD-043). Het oudste bericht staat elke ronde vooraan: brak een
// onverwachte fout de ronde af, dan kwam wat erachter staat nooit aan de beurt. Voor de ketenverzender (ADR-0038) en de
// kennisgever (ADR-0031).

/** Een bericht waarvan het verwerken een onverwachte fout gaf. De fout kan gegevens bevatten: alleen naar `log.fout`. */
export interface MisluktBericht {
  /** Interne ID. */
  readonly bericht: string;
  readonly fout: unknown;
}

/**
 * Doet `werk` voor elk bericht (of zijn ID) en geeft terug wat een fout gaf. `naElk` loopt na elk bericht, ook als het niet lukte. Is er geen
 * verbinding met de database, dan stopt de ronde met die fout: elk volgend bericht zou weer op een verbinding wachten.
 */
export async function perBericht<T extends string | { readonly id: string }>(
  berichten: readonly T[],
  werk: (bericht: T) => Promise<void>,
  naElk: () => Promise<void>,
): Promise<MisluktBericht[]> {
  const mislukt: MisluktBericht[] = [];
  for (const bericht of berichten) {
    try {
      await werk(bericht);
    } catch (fout) {
      if (fout instanceof DatabaseOnbereikbaar) throw fout;
      mislukt.push({ bericht: typeof bericht === 'string' ? bericht : bericht.id, fout });
    }
    await naElk();
  }
  return mislukt;
}
