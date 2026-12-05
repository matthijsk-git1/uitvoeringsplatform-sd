import { randomBytes } from 'node:crypto';

/** Wat de BFF per ingelogde gebruiker bewaart. Tokens verlaten de BFF nooit (ADR-0018). */
export interface Sessie {
  readonly gemeente: string;
  readonly accessToken: string;
  /** Epoch-milliseconden. */
  readonly accessVerlooptOp: number;
  readonly refreshToken?: string | undefined;
  readonly idToken?: string | undefined;
}

/** Een begonnen inlogpoging: wat bij de terugkeer van de realm moet kloppen. */
export interface InlogPoging {
  readonly gemeente: string;
  readonly state: string;
  readonly nonce: string;
  readonly codeVerifier: string;
  /**
   * Het portaal: het bericht waar de inwoner na het inloggen heen gaat, als getoetst ID (`doel-na-inloggen.ts`;
   * ADR-0031, aanvulling 2026-12-05). Blijft in de BFF, niet in een cookie of de state naar de realm.
   */
  readonly bericht?: string | undefined;
}

export interface SessieOpslag {
  maak(sessie: Sessie): string;
  haal(id: string): Sessie | undefined;
  werkBij(id: string, sessie: Sessie): void;
  verwijder(id: string): void;
  bewaarInlog(poging: InlogPoging): string;
  /** Geeft de poging terug en verwijdert hem: elke poging is maar één keer te gebruiken. */
  neemInlog(id: string): InlogPoging | undefined;
}

export interface Termijnen {
  /** Sessie vervalt na zoveel ms zonder gebruik. */
  readonly inactiefMs: number;
  /** Sessie vervalt na zoveel ms, ook bij gebruik. */
  readonly maximaalMs: number;
  /** Een inlogpoging vervalt na zoveel ms. */
  readonly inlogMs: number;
}

/**
 * Er staan al zoveel inlogpogingen open dat er geen bij mag (dreigingsmodel M4). Iedereen kan een
 * inlogpoging starten, ook zonder account; zonder grens vult dat het geheugen van de BFF.
 */
export class TeVeelInlogpogingen extends Error {
  constructor() {
    super('Te veel openstaande inlogpogingen');
    this.name = 'TeVeelInlogpogingen';
  }
}

/** Standaard hoeveel inlogpogingen tegelijk open mogen staan [P]. */
export const STANDAARD_MAXIMAAL_OPEN_INLOGS = 1000;

/** Standaardtermijnen [P]: 30 minuten inactief, 8 uur maximaal, 10 minuten om in te loggen. */
export const STANDAARD_TERMIJNEN: Termijnen = {
  inactiefMs: 30 * 60_000,
  maximaalMs: 8 * 60 * 60_000,
  inlogMs: 10 * 60_000,
};

interface Opgeslagen<T> {
  waarde: T;
  aangemaakt: number;
  laatstGebruikt: number;
}

const nieuwId = (): string => randomBytes(32).toString('base64url');

/**
 * Sessies in het geheugen van één BFF-instantie (ADR-0018): een herstart logt iedereen uit en
 * meer replica's vragen een gedeelde opslag achter dezelfde interface.
 */
export class InMemorySessieOpslag implements SessieOpslag {
  readonly #sessies = new Map<string, Opgeslagen<Sessie>>();
  readonly #inlogs = new Map<string, Opgeslagen<InlogPoging>>();

  constructor(
    private readonly nu: () => number,
    private readonly termijnen: Termijnen = STANDAARD_TERMIJNEN,
    private readonly maximaalOpenInlogs: number = STANDAARD_MAXIMAAL_OPEN_INLOGS,
  ) {}

  maak(sessie: Sessie): string {
    this.#ruimOp();
    const id = nieuwId();
    this.#sessies.set(id, { waarde: sessie, aangemaakt: this.nu(), laatstGebruikt: this.nu() });
    return id;
  }

  haal(id: string): Sessie | undefined {
    const opgeslagen = this.#sessies.get(id);
    if (!opgeslagen) return undefined;
    if (this.#sessieVerlopen(opgeslagen)) {
      this.#sessies.delete(id);
      return undefined;
    }
    opgeslagen.laatstGebruikt = this.nu();
    return opgeslagen.waarde;
  }

  werkBij(id: string, sessie: Sessie): void {
    const opgeslagen = this.#sessies.get(id);
    if (opgeslagen) opgeslagen.waarde = sessie;
  }

  verwijder(id: string): void {
    this.#sessies.delete(id);
  }

  bewaarInlog(poging: InlogPoging): string {
    this.#ruimOp();
    if (this.#inlogs.size >= this.maximaalOpenInlogs) throw new TeVeelInlogpogingen();
    const id = nieuwId();
    this.#inlogs.set(id, { waarde: poging, aangemaakt: this.nu(), laatstGebruikt: this.nu() });
    return id;
  }

  neemInlog(id: string): InlogPoging | undefined {
    const opgeslagen = this.#inlogs.get(id);
    this.#inlogs.delete(id);
    if (!opgeslagen || this.nu() - opgeslagen.aangemaakt > this.termijnen.inlogMs) return undefined;
    return opgeslagen.waarde;
  }

  #sessieVerlopen(opgeslagen: Opgeslagen<Sessie>): boolean {
    const nu = this.nu();
    return (
      nu - opgeslagen.laatstGebruikt > this.termijnen.inactiefMs ||
      nu - opgeslagen.aangemaakt > this.termijnen.maximaalMs
    );
  }

  // Verlopen sessies en pogingen opruimen, zodat het geheugen niet blijft groeien. Pogingen staan
  // op volgorde van aanmaken en hebben allemaal dezelfde termijn: bij de eerste die nog geldt,
  // kan het opruimen stoppen.
  #ruimOp(): void {
    for (const [id, opgeslagen] of this.#sessies) if (this.#sessieVerlopen(opgeslagen)) this.#sessies.delete(id);
    for (const [id, opgeslagen] of this.#inlogs) {
      if (this.nu() - opgeslagen.aangemaakt <= this.termijnen.inlogMs) break;
      this.#inlogs.delete(id);
    }
  }
}
