import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { GEZAGSANTWOORDEN } from '../../domain/gezag.js';
import type { Gezagsaanwijzing, Gezagsaanwijzingen } from '../nagebootste-gezagsbron.js';

// De aanwijzingen voor de nagebootste gezagsbron (migraties 0045 en 0051; ADR-0043). De app-rol leest ze alleen; een test of een
// demo schrijft ze als beheerrol.

function alsAntwoord(waarde: string): Gezagsaanwijzing['antwoord'] {
  const antwoord = [...GEZAGSANTWOORDEN, 'niet bereikbaar' as const].find((a) => a === waarde);
  if (antwoord === undefined) throw new Error('Onbekend antwoord in de aanwijzing voor de nagebootste gezagsbron');
  return antwoord;
}

export const gezagsaanwijzingenUit =
  (databases: GemeenteDatabases): Gezagsaanwijzingen =>
  async (gemeente) =>
    (
      await databases
        .voor(gemeente)
        .selectFrom('nagebootste_gezagsbron_aanwijzing')
        .select(['kind', 'antwoord', 'gezagsdragers', 'in_onderzoek'])
        .execute()
    ).map((rij) => ({
      kind: rij.kind,
      antwoord: alsAntwoord(rij.antwoord),
      gezagsdragers: rij.gezagsdragers,
      inOnderzoek: rij.in_onderzoek,
    }));
