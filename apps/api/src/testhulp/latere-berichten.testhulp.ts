import { sql, type Transaction } from 'kysely';
import type { Schema } from '../database/schema.js';

/** De soorten van `bericht` in de volgorde waarin de migraties ze toevoegden. Een nieuwe soort hoeft er alleen bij als een test ernaar terug gaat. */
const SOORTEN = [
  'ontvangstbevestiging',
  'voorkeur opnieuw instellen',
  'verslag',
  'ontvangstbevestiging aanvraag',
  'beschikking',
  'aanvraag ingetrokken',
  'reactie gevraagd',
  'aanvulling gevraagd',
] as const;

/**
 * Haalt elk bericht weg van een soort die pas na `laatste` kwam, met de verzending van de mail. Een oude migratie kent die soorten niet, en haar check
 * toetst elke bestaande rij, ook die van andere tests in dezelfde database (LES-0011). Alleen in een transactie die altijd teruggaat.
 */
export async function haalLatereBerichtenWeg(
  trx: Transaction<Schema>,
  laatste: (typeof SOORTEN)[number],
): Promise<void> {
  const bekend = SOORTEN.slice(0, SOORTEN.indexOf(laatste) + 1);
  await sql`delete from kennisgevingverzending
    where bericht in (select id from bericht where soort not in (${sql.join(bekend)}))`.execute(trx);
  await sql`delete from bericht where soort not in (${sql.join(bekend)})`.execute(trx);
}

const JEUGDSOORTEN = [
  'ontvangstbevestiging',
  'besluit',
  'aanvraag ingetrokken',
  'reactie gevraagd',
  'aanvulling gevraagd',
] as const;

/** Hetzelfde voor `jeugdbericht`. */
export async function haalLatereJeugdberichtenWeg(
  trx: Transaction<Schema>,
  laatste: (typeof JEUGDSOORTEN)[number],
): Promise<void> {
  const bekend = JEUGDSOORTEN.slice(0, JEUGDSOORTEN.indexOf(laatste) + 1);
  await sql`delete from jeugdkennisgeving
    where bericht in (select id from jeugdbericht where soort not in (${sql.join(bekend)}))`.execute(trx);
  await sql`delete from jeugdbericht where soort not in (${sql.join(bekend)})`.execute(trx);
}
