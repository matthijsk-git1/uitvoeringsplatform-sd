import type { GemeenteId } from '../gemeente/gemeente.js';
import { plekVan } from './plek.js';
import { huidigVerzoek } from './verzoeknummer.js';

// De enige weg naar de log in de API, de kennisgever, de ketenverzender, het betaalproces en de beheercommando's (ADR-0003: gedeelde voorzieningen dragen de
// gemeente als verplicht kenmerk). Een proces schrijft per regel JSON, met tijd, niveau, gemeente en verzoeknummer (AUD-009; ADR-0003,
// aanvulling 2026-12-25). Een commando dat een mens of een script leest, schrijft tekst: `vlietdorp: ronde mislukt: SmtpFout`.
// Van een fout komen alleen de naam, de code en de plek in de code erin, nooit de melding: die kan een BSN, een adres of een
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

type Niveau = 'info' | 'waarschuwing' | 'fout';

/** Eén regel in de log. Scripts en het draaiboek zoeken op `"gemeente":"…","tekst":"…`: die twee blijven naast elkaar. */
interface Logregel {
  readonly tijd: string;
  readonly niveau: Niveau;
  readonly gemeente: LogGemeente;
  readonly tekst: string;
  /** Bij een fout: de naam en de code (`soortVan`). */
  readonly soort?: string;
  /** Bij een verzoek: het nummer dat de BFF gaf (`verzoeknummer.ts`). */
  readonly verzoek?: string;
  /** Bij een fout: waar in de code (`plek.ts`). */
  readonly plek?: readonly string[];
}

type Vorm = (regel: Logregel) => string;

/** Voor een proces. JSON maakt van een nieuwe regel in de tekst `\n`, dus één regel blijft één regel. */
const alsJson: Vorm = (regel) => JSON.stringify(regel);

/** Voor een commando: de gemeente, de tekst en bij een fout de soort ervan. */
export const alsTekst: Vorm = ({ gemeente, tekst, soort }) =>
  soort === undefined ? `${gemeente}: ${tekst}` : `${gemeente}: ${tekst}: ${soort}`;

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
  #vorm: Vorm;

  constructor(
    private readonly schrijver: Logschrijver = naarConsole,
    vorm: Vorm = alsJson,
  ) {
    this.#vorm = vorm;
  }

  /** Voor een commando dat een mens of een script leest, zoals `migreer` en het herstel. Een proces roept dit niet aan. */
  schrijfTekst(): void {
    this.#vorm = alsTekst;
  }

  info(gemeente: LogGemeente, tekst: string): void {
    this.#schrijf('info', gemeente, tekst);
  }

  waarschuwing(gemeente: LogGemeente, tekst: string): void {
    this.#schrijf('waarschuwing', gemeente, tekst);
  }

  /** Met de fout erbij komen de soort en de plek in de regel; de melding van de fout nooit. */
  fout(gemeente: LogGemeente, tekst: string, ...fout: [] | [unknown]): void {
    if (fout.length === 0) return this.#schrijf('fout', gemeente, tekst);
    const plek = plekVan(fout[0]);
    this.#schrijf('fout', gemeente, tekst, { soort: soortVan(fout[0]), ...(plek.length > 0 && { plek }) });
  }

  #schrijf(
    niveau: Niveau,
    gemeente: LogGemeente,
    tekst: string,
    { soort, plek }: Pick<Logregel, 'soort' | 'plek'> = {},
  ): void {
    const verzoek = huidigVerzoek();
    this.schrijver[niveau](
      this.#vorm({
        tijd: new Date().toISOString(),
        niveau,
        gemeente,
        tekst,
        ...(soort !== undefined && { soort }),
        ...(verzoek !== undefined && { verzoek }),
        ...(plek !== undefined && { plek }),
      }),
    );
  }
}

/** De log van het proces, naar stdout en stderr. */
export const log = new Log();
