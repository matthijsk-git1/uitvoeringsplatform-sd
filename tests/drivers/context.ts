import { randomUUID } from 'node:crypto';

// Gedeelde context van de drivers. Een melding-ID uit de specificatie ("M-1") krijgt per
// scenario een uniek achtervoegsel, zodat scenario's elkaar niet in de weg zitten.

let achtervoegsel = randomUUID().slice(0, 8);

export function nieuwScenario(): void {
  achtervoegsel = randomUUID().slice(0, 8);
}

export const uniekId = (melding: string): string => `${melding}-${achtervoegsel}`;
export const isVanDitScenario = (id: string): boolean => id.endsWith(`-${achtervoegsel}`);
export const idUitSpecificatie = (id: string): string => id.slice(0, -(achtervoegsel.length + 1));

/** "Fatima" -> Keycloak-gebruiker "fatima"; "Vlietdorp" -> realm en gemeente "vlietdorp". */
export const gebruikersnaam = (consulent: string): string => consulent.toLowerCase();
export const gemeentecode = (gemeente: string): string => gemeente.toLowerCase();

const werktVoor = new Map<string, string>();
export function legVast(consulent: string, gemeente: string): void {
  werktVoor.set(consulent, gemeentecode(gemeente));
}
export function gemeenteVan(consulent: string): string {
  const gemeente = werktVoor.get(consulent);
  if (!gemeente) throw new Error(`Onbekend voor welke gemeente ${consulent} werkt`);
  return gemeente;
}

export function omgeving(naam: string): string {
  const waarde = process.env[naam];
  if (!waarde) throw new Error(`Omgevingsvariabele ${naam} ontbreekt (zie scripts/ci/test-omgeving.sh)`);
  return waarde;
}
