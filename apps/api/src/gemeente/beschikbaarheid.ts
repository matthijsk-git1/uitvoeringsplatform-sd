import { type Kysely, sql } from 'kysely';
import type { Schema } from '../database/schema.js';
import { log, type Log } from '../log/log.js';
import type { GemeenteId } from './gemeente.js';
import type { GemeenteDatabases } from './gemeente-databases.js';

// Of een gemeente bediend kan worden (ADR-0014, aanvulling 2026-12-23; AUD-007, AUD-048). Per gemeente, zodat een storing bij de
// ene de andere niet raakt. De uitkomst is intern: ze staat in de log, met de gemeente, en nooit in een openbaar antwoord.

export type Stand = 'beschikbaar' | 'onbereikbaar' | 'schema loopt achter';

/** Het schema van de gemeente is ouder dan de code: de API bedient haar niet, ook niet half. */
export class SchemaLooptAchter extends Error {
  constructor() {
    super('Het schema van de gemeente loopt achter op de code');
    this.name = 'SchemaLooptAchter';
  }
}

/** Wat er in de log komt als het verandert. */
interface Bevinding {
  stand: Stand;
  /** De laatste migratie in de database, als die te lezen was. */
  schema?: string | null;
}

export interface BeschikbaarheidOpties {
  wachttijdMs?: number;
  leesStand?: (database: Kysely<Schema>) => Promise<string | null>;
  logboek?: Log;
}

/** De laatste migratie, met de rol van de app (leesrecht sinds migratie 0056). Geen gegevens van de gemeente. */
export async function leesLaatsteMigratie(database: Kysely<Schema>): Promise<string | null> {
  const { rows } = await sql<{ stand: string | null }>`select max(name) as stand from public.kysely_migration`.execute(
    database,
  );
  return rows[0]?.stand ?? null;
}

// De rol mag de stand niet lezen (van vóór migratie 0056) of er zijn nog geen migraties: de database antwoordt wel.
const SCHEMA_TE_OUD: ReadonlySet<unknown> = new Set(['42501', '42P01']);

export class Beschikbaarheid {
  readonly #wachttijdMs: number;
  readonly #leesStand: (database: Kysely<Schema>) => Promise<string | null>;
  readonly #logboek: Log;
  /** Per gemeente de vraag die nog loopt. */
  readonly #lopend = new Map<GemeenteId, Promise<Bevinding>>();
  /** Per gemeente wat er het laatst gemeld is. */
  readonly #gemeld = new Map<GemeenteId, string>();
  /** Per gemeente of het schema paste, de laatste keer dat het te lezen was. Een controle die mislukt, verandert dit niet. */
  readonly #schemaPast = new Map<GemeenteId, boolean>();

  /** `verwacht`: de laatste migratie die deze code kent. */
  constructor(
    private readonly databases: GemeenteDatabases,
    private readonly verwacht: string,
    opties: BeschikbaarheidOpties = {},
  ) {
    // Korter dan de time-out van de readinessProbe (3 seconden).
    this.#wachttijdMs = opties.wachttijdMs ?? 2000;
    this.#leesStand = opties.leesStand ?? leesLaatsteMigratie;
    this.#logboek = opties.logboek ?? log;
  }

  /** De stand van elke gemeente, tegelijk gevraagd: wachten op de ene houdt de andere niet op. */
  async standen(): Promise<ReadonlyMap<GemeenteId, Stand>> {
    return new Map(
      await Promise.all(this.databases.gemeenten.map(async (g) => [g, (await this.#controleer(g)).stand] as const)),
    );
  }

  /**
   * Mag een verzoek van deze gemeente door? Nee als het schema achterloopt op de code: dan zou de gemeente half werken. Vraagt de
   * database alleen zolang er geen passend schema gezien is; daarna houdt `standen` het bij (de probe, elke vijf seconden). Zo wacht
   * bij een storing niet elk verzoek ook nog op deze controle. Is de stand niet te lezen, dan geldt wat er het laatst gelezen is: een
   * vastgestelde achterstand blijft gelden tot een controle een passend schema leest. Is er nog nooit iets gelezen, dan ja: het
   * verzoek merkt de storing zelf.
   */
  async schemaPast(gemeente: GemeenteId): Promise<boolean> {
    if (this.#schemaPast.get(gemeente) === true) return true;
    await this.#controleer(gemeente);
    return this.#schemaPast.get(gemeente) ?? true;
  }

  async #controleer(gemeente: GemeenteId): Promise<Bevinding> {
    let wekker: ReturnType<typeof setTimeout> | undefined;
    const telaat = new Promise<Bevinding>((klaar) => {
      wekker = setTimeout(() => klaar({ stand: 'onbereikbaar' }), this.#wachttijdMs);
    });
    try {
      const bevinding = await Promise.race([this.#vraag(gemeente), telaat]);
      this.#meld(gemeente, bevinding);
      return bevinding;
    } finally {
      clearTimeout(wekker);
    }
  }

  /**
   * Per gemeente loopt hoogstens één vraag tegelijk: hangt de database, dan wacht een volgende controle op dezelfde vraag. Zo
   * houden controles hoogstens één verbinding uit de pool van vijf vast (bevinding van de review op #361).
   */
  #vraag(gemeente: GemeenteId): Promise<Bevinding> {
    const lopend = this.#lopend.get(gemeente);
    if (lopend !== undefined) return lopend;
    const vraag = this.#leesStand(this.databases.voor(gemeente))
      .then(
        (schema): Bevinding => ({
          // De namen beginnen met een nummer van vier cijfers.
          stand: schema !== null && schema >= this.verwacht ? 'beschikbaar' : 'schema loopt achter',
          schema,
        }),
        (fout: unknown): Bevinding => ({
          stand: SCHEMA_TE_OUD.has((fout as { code?: unknown } | null)?.code) ? 'schema loopt achter' : 'onbereikbaar',
        }),
      )
      .then((bevinding) => {
        // Hier en niet in #controleer: ook een antwoord dat na de wachttijd komt, telt.
        if (bevinding.stand !== 'onbereikbaar') this.#schemaPast.set(gemeente, bevinding.stand === 'beschikbaar');
        return bevinding;
      })
      .finally(() => this.#lopend.delete(gemeente));
    this.#lopend.set(gemeente, vraag);
    return vraag;
  }

  /** Alleen als het verandert, zodat een probe elke paar seconden de log niet vult. */
  #meld(gemeente: GemeenteId, { stand, schema }: Bevinding): void {
    const nieuwer = stand === 'beschikbaar' && typeof schema === 'string' && schema > this.verwacht;
    const sleutel = nieuwer ? 'schema nieuwer' : stand;
    const vorige = this.#gemeld.get(gemeente) ?? 'beschikbaar';
    if (sleutel === vorige) return;
    this.#gemeld.set(gemeente, sleutel);
    if (stand === 'onbereikbaar') {
      this.#logboek.waarschuwing(gemeente, 'gereedheid: de database antwoordt niet');
    } else if (stand === 'schema loopt achter') {
      this.#logboek.fout(
        gemeente,
        `gereedheid: het schema (${schema ?? 'stand niet te lezen'}) loopt achter op de code (${this.verwacht}); deze gemeente krijgt 503`,
      );
    } else if (nieuwer) {
      this.#logboek.waarschuwing(
        gemeente,
        `gereedheid: het schema (${schema}) is nieuwer dan de code (${this.verwacht})`,
      );
    } else {
      this.#logboek.info(gemeente, 'gereedheid: weer beschikbaar');
    }
  }
}
