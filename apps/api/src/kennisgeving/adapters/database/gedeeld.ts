import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import type { Voorkeuropslag } from '../../application/eerste-voorkeur.js';
import type { Kennisgevingopslag } from '../../application/kennisgever.js';
import { type Poging, UITKOMSTEN } from '../../domain/kennisgeving.js';
import { moetOpnieuwInstellen } from './opnieuw-instellen.js';

// Wat voor elk domein met berichten gelijk is in de database (ADR-0031): het slot op een bericht, de voorkeur van de inwoner
// en hoe een poging eruitziet. De berichten en de pogingen zelf staan in de tabellen van het domein.

/** [P] Hoogstens zoveel berichten per gemeente, per domein en per ronde; de rest volgt in de volgende ronde. */
export const PER_RONDE = 100;

/** Twee kennisgevers tegelijk: wie het slot op een bericht niet krijgt, slaat het over. */
export async function krijgtSlot(trx: Transaction<Schema>, bericht: string): Promise<boolean> {
  const { rows } = await sql<{ slot: boolean }>`
    select pg_try_advisory_xact_lock(hashtextextended(${`kennisgeving:${bericht}`}, 0)) as slot`.execute(trx);
  return rows[0]?.slot === true;
}

export function pogingUit(rij: { readonly uitkomst: string; readonly tijdstip: Date | string }): Poging {
  const uitkomst = UITKOMSTEN.find((u) => u === rij.uitkomst);
  if (uitkomst === undefined) throw new Error('Onbekende uitkomst van een kennisgeving in de database');
  return { uitkomst, tijdstip: new Date(rij.tijdstip).toISOString() };
}

export const voorkeurIn = (
  trx: Transaction<Schema>,
): Pick<Kennisgevingopslag, 'voorkeur' | 'moetOpnieuwInstellen'> => ({
  voorkeur: async (persoon) => {
    const rij = await trx
      .selectFrom('kennisgevingvoorkeur')
      .select(['id', 'adres', 'wil_kennisgeving'])
      .where('persoon', '=', persoon)
      .orderBy('tijdstip', 'desc')
      .orderBy('id', 'desc')
      .executeTakeFirst();
    return rij && { id: rij.id, adres: rij.adres, wilKennisgeving: rij.wil_kennisgeving };
  },
  moetOpnieuwInstellen: async (persoon) => moetOpnieuwInstellen(trx, persoon),
});

/** De app-rol voegt alleen toe; de laatste voorkeur telt. Ze wijzigt niets, dus geen rij-lock maar een advisory lock. */
export const nieuweVoorkeurIn = (
  trx: Transaction<Schema>,
): Pick<Voorkeuropslag, 'vergrendelVoorkeur' | 'voegVoorkeurToe'> => ({
  vergrendelVoorkeur: async (persoon) => {
    await sql`select pg_advisory_xact_lock(hashtextextended(${`voorkeur:${persoon}`}, 0))`.execute(trx);
  },
  voegVoorkeurToe: async (persoon, voorkeur, tijdstip) => {
    await trx
      .insertInto('kennisgevingvoorkeur')
      .values({ persoon, adres: voorkeur.adres, wil_kennisgeving: voorkeur.wilKennisgeving, tijdstip })
      .execute();
  },
});

/**
 * Het e-mailadres dat bij een inzending is vastgelegd: de voorkeur kreeg dan het tijdstip van ontvangst
 * (`legEersteVoorkeurVast`; ADR-0046).
 */
export async function adresVanInzending(
  trx: Transaction<Schema>,
  persoon: string,
  ontvangenOp: Date,
): Promise<string | undefined> {
  const rij = await trx
    .selectFrom('kennisgevingvoorkeur')
    .select('adres')
    .where('persoon', '=', persoon)
    .where('tijdstip', '=', ontvangenOp)
    .executeTakeFirst();
  return rij?.adres ?? undefined;
}
