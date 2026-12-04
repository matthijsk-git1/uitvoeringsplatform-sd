import { randomUUID } from 'node:crypto';

// Gedeelde context van de drivers. Een melding-ID uit de specificatie ("M-1") krijgt per
// scenario een uniek achtervoegsel, zodat scenario's elkaar niet in de weg zitten.

let achtervoegsel = randomUUID().slice(0, 8);
// Een melding die een inwoner in het portaal doet, krijgt haar ID van de API, niet uit de specificatie. De
// driver die meldt, legt dat ID hier vast; de drivers noemen zo'n melding bij dat ID. Zo ook het ID van een verslag,
// zodat de auditvragen het vinden.
const gemeld = new Set<string>();

export function nieuwScenario(): void {
  achtervoegsel = randomUUID().slice(0, 8);
  gemeld.clear();
}

export function legIdVast(id: string): void {
  gemeld.add(id);
}

export const uniekId = (melding: string): string => `${melding}-${achtervoegsel}`;
/** Het ID bij de API: zoals de API het gaf (een melding uit het portaal), of uit de specificatie met het achtervoegsel. */
export const apiId = (melding: string): string => (gemeld.has(melding) ? melding : uniekId(melding));
export const isVanDitScenario = (id: string): boolean => gemeld.has(id) || id.endsWith(`-${achtervoegsel}`);
export const idUitSpecificatie = (id: string): string =>
  gemeld.has(id) ? id : id.slice(0, -(achtervoegsel.length + 1));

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

// Teams uit de specificatie ("Team Noord") krijgen per scenario een eigen ID via uniekId, zodat
// lidmaatschappen uit eerdere scenario's niet meetellen (bouwplan teamleider, beslispunt 4). De naam blijft zoals in
// de specificatie; in het ID wordt elk ander teken dan een letter, cijfer of streepje een streepje ("Team-Noord-..."),
// want de database neemt alleen die vorm aan (migratie 0023, #264).
export const teamId = (team: string): string => uniekId(team).replace(/[^A-Za-z0-9-]/g, '-');

const teamVan = new Map<string, string>();
export function legTeamVast(team: string, gemeente: string): void {
  teamVan.set(team, gemeentecode(gemeente));
}
export function gemeenteVanTeam(team: string): string {
  const gemeente = teamVan.get(team);
  if (!gemeente) throw new Error(`Onbekend bij welke gemeente ${team} hoort`);
  return gemeente;
}

export function omgeving(naam: string): string {
  const waarde = process.env[naam];
  if (!waarde) throw new Error(`Omgevingsvariabele ${naam} ontbreekt (zie scripts/ci/test-omgeving.sh)`);
  return waarde;
}
