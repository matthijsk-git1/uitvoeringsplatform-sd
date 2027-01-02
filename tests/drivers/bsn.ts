import { ONBEKEND_BSN, type Testinwoner, TESTINWONERS } from '../../apps/api/src/personen/adapters/testinwoners.ts';
import type { ContactmomentBij } from '../dsl/poorten.ts';
import { gebruikersnaam, gemeenteVan } from './context.ts';

// De BSN's die de drivers nodig hebben (het contactmoment, R-019), uit de ene tabel met testinwoners van de API
// (`apps/api/src/personen/adapters/testinwoners.ts`; plan-testgegevens-brp-v.md, stap B1). De DSL en de stappen kennen
// geen BSN: zij noemen een inwoner bij naam of zeggen "een onbekende". Een BSN komt in geen foutmelding, log of naam
// van een stap (CM5).

/** Een BSN dat geen gemeente kan kennen; zie de tabel met testinwoners. */
export { ONBEKEND_BSN };

/**
 * Het BSN van een testinwoner ("Kees"): hetzelfde nummer als de claim `bsn` van de gesimuleerde DigiD waarmee hij meldt
 * (ADR-0025). De inwoner moet wonen in de gemeente die het scenario noemt.
 */
export function bsnVan(inwoner: string): string {
  const gevonden = (TESTINWONERS as Readonly<Record<string, Testinwoner>>)[gebruikersnaam(inwoner)];
  if (!gevonden) throw new Error(`${inwoner} is geen testinwoner`);
  if (gevonden.gemeente !== gemeenteVan(inwoner)) {
    throw new Error(`${inwoner} is een testinwoner van ${gevonden.gemeente}, niet van ${gemeenteVan(inwoner)}`);
  }
  return gevonden.bsn;
}

/**
 * Wat de gesimuleerde BRP over dit BSN geeft, voor een testgegeven dat een persoon met herkomst `brp` neerzet. Zonder naam en geboortedatum zou hij
 * verschillen van wat de API schrijft (R-006), en past zijn aanvraag voor bijzondere bijstand niet in de route (R-062 van inkomen).
 */
export function brpGegevensBij(bsn: string) {
  const gevonden = Object.values<Testinwoner>(TESTINWONERS).find((inwoner) => inwoner.bsn === bsn);
  if (!gevonden) throw new Error('Dit BSN is niet van een testinwoner');
  const { voornamen, achternaam, geboortedatum, postcode, huisnummer } = gevonden;
  return { voornamen, achternaam, geboortedatum, postcode, huisnummer };
}

/** Wat een inwoner over een andere testinwoner als partner opgeeft (R-098 van inkomen), met de eigen geboortedatum of die van een dag later. */
export function partnergegevens(naam: string, geboortedatumKlopt: boolean): { bsn: string; geboortedatum: string } {
  const bsn = bsnVan(naam);
  const { geboortedatum } = brpGegevensBij(bsn);
  if (geboortedatumKlopt) return { bsn, geboortedatum };
  const anders = new Date(`${geboortedatum}T00:00:00Z`);
  anders.setUTCDate(anders.getUTCDate() + 1);
  return { bsn, geboortedatum: anders.toISOString().slice(0, 10) };
}

/** Het BSN bij een contactmoment, of undefined bij een anoniem contactmoment. */
export function bsnBij(bij: ContactmomentBij): string | undefined {
  if (bij === 'niemand') return undefined;
  return bij === 'een onbekende' ? ONBEKEND_BSN : bsnVan(bij.inwoner);
}
