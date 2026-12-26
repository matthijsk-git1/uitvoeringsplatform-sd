import { type ColumnType, type Generated, Kysely, sql } from 'kysely';
import { voegRollenToe } from '../database/rollen-toevoegen.js';
import type { Schema } from '../database/schema.js';
import { type Gedrag, GEDRAGINGEN, standenNa } from './gedrag.js';
import type { AanTeBiedenBetaling, Systeemantwoord } from '../inkomen/application/financieel-systeem.js';

// De eigen administratie van het nagebootste financiële systeem, in een eigen database op dezelfde postgres (ADR-0049, optie 5A). Een herstel van een gemeente
// zet haar niet terug. Elke ontvangst is een rij, ook een dubbele: zo telt een test hoe vaak er is betaald. Alleen synthetische gegevens.

export const DATABASE = 'financieel_nagebootst';
export const ROL = 'financieel_nagebootst';

export interface AdministratieSchema {
  ontvangst: {
    id: Generated<string>;
    gemeente: string;
    kenmerk: string;
    rekeningnummer: string;
    naam: string;
    bedrag: number;
    ontvangen_op: ColumnType<Date, string, never>;
  };
  /** Het gedrag voor één kenmerk; alleen een test of demo zet er een rij in. */
  aanwijzing: { gemeente: string; kenmerk: string; gedrag: string };
}

/** Maakt de rol en de tabellen die er nog niet zijn. Herhaalbaar; er gaat niets weg. Met de beheerrol, in de eigen database. */
export async function richtIn(db: Kysely<AdministratieSchema>, wachtwoord: string): Promise<void> {
  // Alleen de rol uit de gedeelde functie; ze kent geen tabel.
  const rol = { gemeente: DATABASE as never, database: DATABASE, gebruiker: ROL, wachtwoord };
  await voegRollenToe(db as unknown as Kysely<Schema>, [rol], true);
  await sql`create table if not exists ontvangst (
    id bigint generated always as identity primary key,
    gemeente text not null,
    kenmerk text not null,
    rekeningnummer text not null,
    naam text not null,
    bedrag integer not null check (bedrag > 0),
    ontvangen_op timestamptz not null
  )`.execute(db);
  await sql`create index if not exists ontvangst_kenmerk on ontvangst (gemeente, kenmerk)`.execute(db);
  await sql`create table if not exists aanwijzing (
    gemeente text not null,
    kenmerk text not null,
    gedrag text not null,
    primary key (gemeente, kenmerk)
  )`.execute(db);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- GRANT kent geen parameters; een vaste naam uit de code
  await sql`grant select, insert on ontvangst to ${sql.id(ROL)}`.execute(db);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- GRANT kent geen parameters; een vaste naam uit de code
  await sql`grant select on aanwijzing to ${sql.id(ROL)}`.execute(db);
}

/** Een regel uit de lijst van ontvangen opdrachten. */
export interface GemeldeOntvangst {
  readonly kenmerk: string;
  readonly rekeningnummer: string;
  readonly naam: string;
  readonly bedrag: number;
  readonly ontvangenOp: string;
  readonly standen: readonly Systeemantwoord[];
}

/** Undefined: er komt geen antwoord. */
export type Antwoord = readonly Systeemantwoord[] | undefined;

export class Administratie {
  constructor(
    private readonly db: Kysely<AdministratieSchema>,
    private readonly nu: () => string,
    private readonly uitvoerenNaSeconden: number,
  ) {}

  async ontvang(gemeente: string, betaling: AanTeBiedenBetaling): Promise<Antwoord> {
    const { kenmerk, rekeningnummer, naam, bedrag } = betaling;
    const gedrag = await this.#gedrag(gemeente, kenmerk);
    if (gedrag === 'niet ontvangen') return undefined;
    await this.db
      .insertInto('ontvangst')
      .values({ gemeente, kenmerk, rekeningnummer, naam, bedrag, ontvangen_op: this.nu() })
      .execute();
    return gedrag === 'geen antwoord' ? undefined : this.standen(gemeente, kenmerk);
  }

  /** Leeg als er geen opdracht met dit kenmerk is. */
  async standen(gemeente: string, kenmerk: string): Promise<readonly Systeemantwoord[]> {
    const ontvangst = await this.db
      .selectFrom('ontvangst')
      .select('ontvangen_op')
      .where('gemeente', '=', gemeente)
      .where('kenmerk', '=', kenmerk)
      .orderBy('id')
      .limit(1)
      .executeTakeFirst();
    if (ontvangst === undefined) return [];
    const verstreken = (Date.parse(this.nu()) - ontvangst.ontvangen_op.getTime()) / 1000;
    return standenNa(await this.#gedrag(gemeente, kenmerk), verstreken, this.uitvoerenNaSeconden);
  }

  /** Elk kenmerk één keer, zoals het voor het eerst binnenkwam. */
  async ontvangenSinds(gemeente: string, sinds: string | null): Promise<readonly GemeldeOntvangst[]> {
    const eerste = await this.db
      .selectFrom('ontvangst')
      .select(['kenmerk', 'rekeningnummer', 'naam', 'bedrag', 'ontvangen_op'])
      .distinctOn('kenmerk')
      .where('gemeente', '=', gemeente)
      .orderBy('kenmerk')
      .orderBy('id')
      .execute();
    const lijst: GemeldeOntvangst[] = [];
    for (const { ontvangen_op, ...opdracht } of eerste) {
      if (sinds !== null && ontvangen_op.getTime() < Date.parse(sinds)) continue;
      const standen = await this.standen(gemeente, opdracht.kenmerk);
      lijst.push({ ...opdracht, ontvangenOp: ontvangen_op.toISOString(), standen });
    }
    return lijst;
  }

  async #gedrag(gemeente: string, kenmerk: string): Promise<Gedrag> {
    const rij = await this.db
      .selectFrom('aanwijzing')
      .select('gedrag')
      .where('gemeente', '=', gemeente)
      .where('kenmerk', '=', kenmerk)
      .executeTakeFirst();
    if (rij === undefined) return 'uitvoeren';
    const gedrag = GEDRAGINGEN.find((g) => g === rij.gedrag);
    if (gedrag === undefined) throw new Error('Onbekend gedrag in de nagebootste administratie');
    return gedrag;
  }
}
