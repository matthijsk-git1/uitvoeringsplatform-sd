import { readFileSync } from 'node:fs';
import type { ContactmomentBij } from '../dsl/poorten.ts';
import { gebruikersnaam, gemeenteVan } from './context.ts';

// De BSN's die de drivers nodig hebben (het contactmoment, R-019). Alleen synthetische nummers ([Q] V11, zie
// apps/api/src/personen/adapters/gesimuleerde-brp.ts). De DSL en de stappen kennen geen BSN: zij noemen een inwoner
// bij naam of zeggen "een onbekende". Een BSN komt in geen foutmelding, log of naam van een stap (CM5).

/**
 * Een BSN dat geen gemeente kan kennen: het staat niet in de gesimuleerde BRP en bij geen testinwoner in de realms, en
 * het haalt de elfproef niet. Een persoon ontstaat alleen bij een melding, en melden kan alleen met een BSN dat de BRP
 * kent. Hetzelfde nummer als in de toegankelijkheidscheck (tests/toegankelijkheid/werkplek/80-contactmoment.ts).
 */
export const ONBEKEND_BSN = '999999999';

interface Realm {
  users?: { username?: string; attributes?: { bsn?: string[] } }[];
}

const realms = new Map<string, Realm>();
function realm(gemeente: string): Realm {
  const bestaand = realms.get(gemeente);
  if (bestaand) return bestaand;
  const gelezen = JSON.parse(
    readFileSync(new URL(`../../infra/keycloak/realms/${gemeente}.json`, import.meta.url), 'utf8'),
  ) as Realm;
  realms.set(gemeente, gelezen);
  return gelezen;
}

/**
 * Het BSN van een testinwoner ("Sam"), uit het attribuut `bsn` in de realm-export van zijn gemeente: hetzelfde nummer
 * als de claim `bsn` van de gesimuleerde DigiD waarmee hij meldt (ADR-0025).
 */
export function bsnVan(inwoner: string): string {
  const gebruiker = gebruikersnaam(inwoner);
  const bsn = realm(gemeenteVan(inwoner)).users?.find((u) => u.username === gebruiker)?.attributes?.bsn?.[0];
  if (!bsn) throw new Error(`${inwoner} heeft geen BSN in de realm-export van zijn gemeente`);
  return bsn;
}

/** Het BSN bij een contactmoment, of undefined bij een anoniem contactmoment. */
export function bsnBij(bij: ContactmomentBij): string | undefined {
  if (bij === 'niemand') return undefined;
  return bij === 'een onbekende' ? ONBEKEND_BSN : bsnVan(bij.inwoner);
}
