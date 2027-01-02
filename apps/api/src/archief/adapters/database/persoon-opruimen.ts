import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { personenverwijderaarIn } from '../../../personen/adapters/database/personen-verwijderen.js';
import type { Personenverwijderaar } from '../../../personen/application/personenopslag.js';
import { type PersoonInGebruik, persoonInGebruik } from './persoon-in-gebruik.js';

// De personen van een vernietigde zaak, van elk domein (R-036; ADR-0041; ADR-0042, optie 4A): wie nergens meer bekend is, gaat mee.

type Trx = Transaction<Schema>;

/**
 * R-036 (P9): de persoon gaat mee als geen enkel domein hem daarna nog kent (`persoon-in-gebruik.ts`; ADR-0042, optie
 * 4A). Geeft de herkomsten van de persoon terug, of undefined als hij blijft. De persoon zelf verwijdert de module
 * personen (ADR-0025).
 */
async function verwijderPersoonZonderZaak(
  trx: Trx,
  personen: Personenverwijderaar,
  persoon: string,
  inGebruik: PersoonInGebruik,
): Promise<string[] | undefined> {
  if (await inGebruik(trx, persoon)) return undefined;

  await sql`delete from kennisgeving_opnieuw_instellen where persoon = ${persoon}`.execute(trx);
  await sql`delete from kennisgevingverzending
    where voorkeur in (select k.id from kennisgevingvoorkeur k where k.persoon = ${persoon})
      or bericht in (select b.id from bericht b where b.persoon = ${persoon} and b.melding is null)`.execute(trx);
  // Een bericht bij een zaak houdt de persoon vast; hier staat er dus hoogstens een zonder zaak (KG9, AUD-039).
  await sql`delete from bericht where persoon = ${persoon} and melding is null`.execute(trx);
  await sql`delete from kennisgevingvoorkeur where persoon = ${persoon}`.execute(trx);
  await sql`delete from instemming_portaal where persoon = ${persoon}`.execute(trx);
  return personen.verwijder(persoon);
}

/** Een herkomst waar geen zaak en geen persoon meer naar verwijst, gaat mee. */
async function verwijderLozeHerkomst(trx: Trx, personen: Personenverwijderaar, herkomst: string): Promise<void> {
  const { rows } = await sql<{ koppelt: boolean }>`
    select exists (select 1 from betrokkenheid b where b.koppelherkomst = ${herkomst})
      or exists (select 1 from inkomensaanvraag a where a.koppelherkomst = ${herkomst})
      or exists (select 1 from inkomenspartner p where p.koppelherkomst = ${herkomst}) as koppelt`.execute(trx);
  if (rows[0]?.koppelt === false) await personen.verwijderHerkomstZonderPersoon(herkomst);
}

/** Elke persoon waar na het verwijderen van de zaak niets meer naar wijst, met de herkomsten. Geeft het aantal personen. */
export async function ruimPersonenOp(
  trx: Trx,
  personen: readonly string[],
  herkomsten: readonly string[],
  inGebruik: PersoonInGebruik = persoonInGebruik,
): Promise<{ readonly personen: number }> {
  const personenopslag = personenverwijderaarIn(trx);
  const los = new Set(herkomsten);
  let weg = 0;
  for (const persoon of personen) {
    const vanPersoon = await verwijderPersoonZonderZaak(trx, personenopslag, persoon, inGebruik);
    if (vanPersoon === undefined) continue;
    weg += 1;
    for (const herkomst of vanPersoon) los.add(herkomst);
  }
  for (const herkomst of [...los].sort()) await verwijderLozeHerkomst(trx, personenopslag, herkomst);
  return { personen: weg };
}
