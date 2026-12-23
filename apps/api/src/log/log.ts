import type { GemeenteId } from '../gemeente/gemeente.js';

// De enige weg naar de log in de API, de kennisgever en de migratie (ADR-0003: gedeelde voorzieningen dragen de
// gemeente als verplicht kenmerk). Elke regel begint met de gemeente, zoals `vlietdorp: ronde mislukt: SmtpFout`.
// Van een fout komen alleen de naam en de code in de regel, nooit de melding: die kan een BSN, een adres of een
// waarde uit de database bevatten (security.md, dreigingsmodel I7 en KG3). De tekst zelf noemt alleen interne ID's.

/**
 * Voor een regel die niet bij één gemeente hoort, zoals het opstarten of een verzoek zonder geldig token. Een
 * gemeentenaam begint met een letter (`gemeentenaam` in `configuratie.ts`), dus `-` is nooit een gemeente. Liever
 * dan `platform`: bij een verzoek zonder token weten we de gemeente niet, en dat is niet hetzelfde als het platform.
 */
export const GEEN_GEMEENTE = '-';

/** Een gemeente uit het token of de configuratie, of expliciet geen. Een gewone string kan het niet zijn. */
export type LogGemeente = GemeenteId | typeof GEEN_GEMEENTE;

// De naam van een gemeentedatabase: gemeente_<naam>, met de naam zoals `gemeentenaam` in `configuratie.ts`.
const GEMEENTEDATABASE = /^gemeente_([a-z][a-z0-9_]*)$/;

/**
 * De gemeente voor de log van een migratie, uit `current_database()`. Een migratie krijgt van Kysely alleen een
 * verbinding, geen gemeente; de migraties leiden de app-rol er ook uit af. Alleen voor de log: hier mag de naam zonder
 * `parseGemeente` een gemeente heten, omdat hij alleen in een logregel komt en nergens een database kiest. Een andere
 * naam geeft `-` (#196 punt 2).
 */
export function gemeenteVanDatabase(database: string | undefined): LogGemeente {
  const naam = GEMEENTEDATABASE.exec(database ?? '')?.[1];
  return naam === undefined ? GEEN_GEMEENTE : (naam as GemeenteId);
}

// Een naam of code ziet eruit als een woord (`SmtpFout`, `EENVELOPE`, `57P01`). Anders laten we hem weg.
const WOORD = /^[\w.-]{1,64}$/;

const codeVan = (fout: unknown): string | undefined =>
  typeof fout === 'object' && fout !== null && 'code' in fout && WOORD.test(String(fout.code))
    ? String(fout.code)
    : undefined;

/**
 * De naam van de fout en een eventuele code, zoals `SmtpFout (EENVELOPE)`. Heeft een fout zelf geen code, dan die van de oorzaak
 * (`DatabaseOnbereikbaar (ECONNREFUSED)`). Bij een niet-Error de soort.
 */
export function soortVan(fout: unknown): string {
  const naam = fout instanceof Error ? (WOORD.test(fout.name) ? fout.name : 'Error') : typeof fout;
  const code = codeVan(fout) ?? (fout instanceof Error ? codeVan(fout.cause) : undefined);
  return code === undefined ? naam : `${naam} (${code})`;
}

/** De regel: de gemeente, de tekst en bij een fout de soort ervan. */
export function logregel(gemeente: LogGemeente, tekst: string, ...fout: [] | [unknown]): string {
  return fout.length === 0 ? `${gemeente}: ${tekst}` : `${gemeente}: ${tekst}: ${soortVan(fout[0])}`;
}

/** Waar de regels heen gaan; in tests een lijst. */
export interface Logschrijver {
  info(regel: string): void;
  waarschuwing(regel: string): void;
  fout(regel: string): void;
}

// De enige plek in de API waar console mag (eslint no-console, #196 punt 2).
/* eslint-disable no-console */
const naarConsole: Logschrijver = {
  info: (regel) => console.log(regel),
  waarschuwing: (regel) => console.warn(regel),
  fout: (regel) => console.error(regel),
};
/* eslint-enable no-console */

export class Log {
  constructor(private readonly schrijver: Logschrijver = naarConsole) {}

  info(gemeente: LogGemeente, tekst: string): void {
    this.schrijver.info(logregel(gemeente, tekst));
  }

  waarschuwing(gemeente: LogGemeente, tekst: string): void {
    this.schrijver.waarschuwing(logregel(gemeente, tekst));
  }

  /** Met de fout erbij komt de soort achter de tekst; de melding van de fout nooit. */
  fout(gemeente: LogGemeente, tekst: string, ...fout: [] | [unknown]): void {
    this.schrijver.fout(logregel(gemeente, tekst, ...fout));
  }
}

/** De log van het proces, naar stdout en stderr. */
export const log = new Log();
