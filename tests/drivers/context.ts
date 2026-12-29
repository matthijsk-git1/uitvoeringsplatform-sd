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
  teamsVanDitScenario.clear();
  systeemId.clear();
}

/**
 * De ondertekeningen die dit scenario voor een latere dag vastlegde (R-074), per gemeente. `ruimOp` trekt in wat er dan nog gepland staat, ook na
 * een fout: anders ondertekent er over een maand een ander in een omgeving die blijft staan (LES-0011).
 */
export const geplandeOndertekeningen: { gemeente: string; dag: string }[] = [];

/** De producten die dit scenario voor een latere dag vastlegde (R-075), en de aanbieders die het toevoegde. `ruimOp` haalt ze weer weg. */
export const geplandeProducten: { gemeente: string; voorziening: string; dag: string }[] = [];
/** De gemeenten waar dit scenario de signaalgrens van het onderzoek wijzigde (R-077). */
export const gewijzigdeSignaalgrenzen = new Set<string>();
/** De controles die dit scenario aanzette, met de ingangsdag (R-078). `ruimOp` zet terug wat er gold. */
export const gewijzigdeControles: { gemeente: string; controle: string; dag: string }[] = [];
/**
 * De voorstellen die dit scenario deed (R-079 en R-080); `controle` is null bij het beleid. `ruimOp` handelt af wat nog openstaat, en laat een goedgekeurde
 * controle niet doorgaan.
 */
export const gedaneVoorstellen: { gemeente: string; controle: string | null; dag: string }[] = [];
export const nieuweAanbieders: { gemeente: string; agbCode: string }[] = [];

export function legIdVast(id: string): void {
  gemeld.add(id);
}

export const uniekId = (melding: string): string => `${melding}-${achtervoegsel}`;

/**
 * Het eigen e-mailadres van een inwoner in dit scenario, voor de kennisgeving (R-021): verzonnen, op example.nl en uniek
 * per scenario, zodat de mail in Mailpit van dit scenario is (LES-0011; berichten-en-kennisgeving.feature).
 */
export const eigenAdres = (inwoner: string): string => `${uniekId(inwoner).toLowerCase()}@example.nl`;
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
  teamsVanDitScenario.set(team, gemeentecode(gemeente));
}

// De teams van dit scenario, met hun gemeente: zo kijken de drivers alleen naar deze teams, nooit naar "alle teams"
// (LES-0011), en haalt het opruimen alleen hun lidmaatschappen weg. Een team dat een beheerder aanmaakt, krijgt zijn ID
// van het systeem (R-023, BH1); de driver legt dat hier vast, zoals legIdVast bij een melding uit het portaal.
const teamsVanDitScenario = new Map<string, string>();
const systeemId = new Map<string, string>();

export function legTeamIdVast(team: string, id: string, gemeente: string): void {
  systeemId.set(team, id);
  legTeamVast(team, gemeente);
}

/** Het ID van een team uit de specificatie: van het systeem als een beheerder het aanmaakte, anders uit `teamId`. */
export const idVanTeam = (team: string): string => systeemId.get(team) ?? teamId(team);

/**
 * De naam van een team uit de specificatie zoals hij in de gemeente staat: met het achtervoegsel van het scenario
 * ("Team Noord-1a2b3c4d"), zodat de beheerder het team van dit scenario op naam vindt tussen de teams uit eerdere runs
 * en de demo (beheer.feature). Een naam die het achtervoegsel al heeft (de toegankelijkheidscheck), blijft zoals hij is.
 */
export const teamnaam = (team: string): string => (team.endsWith(`-${achtervoegsel}`) ? team : uniekId(team));

/** De teams van dit scenario: naam uit de specificatie, ID en gemeente. */
export const teamsVanHetScenario = (): readonly { team: string; id: string; gemeente: string }[] =>
  [...teamsVanDitScenario].map(([team, gemeente]) => ({ team, id: idVanTeam(team), gemeente }));

/** Het team van dit scenario met dit ID, of undefined als het niet van dit scenario is. */
export const teamBijId = (id: string): string | undefined => teamsVanHetScenario().find((t) => t.id === id)?.team;

/** De naam uit de specificatie bij een naam zoals hij in de gemeente staat; een andere naam blijft zoals hij is. */
export const teamUitNaam = (naam: string): string =>
  teamsVanHetScenario().find((t) => teamnaam(t.team) === naam)?.team ?? naam;

/** De medewerkers en inwoners uit de specificatie, met hun gemeente (zie legVast). */
export const bekendeGebruikers = (): readonly string[] => [...werktVoor.keys()];

/** Het team dat de meldingen uit het portaal krijgt: het standaardteam uit migratie 0004 (ADR-0020). */
export const STANDAARDTEAM = 'standaard';
/** Een verzonnen wijk van Vlietdorp, alleen voor de scenario's: elke inwoner over wie een scenario dat zegt, woont daar (R-081). De naam staat in `wijk.testhulp.ts`. */
export const SCENARIOWIJK = '0518Z4';
/** Null is "dat team" in de specificatie: het team dat de meldingen uit het portaal krijgt. */
export const idVanTeamOfPortaalteam = (team: string | null): string =>
  team === null ? STANDAARDTEAM : idVanTeam(team);

/** De dag in Nederland, met zoveel dagen erbij; de API leest de echte klok (ADR-0015), de specificatie zegt "vandaag". */
export function dagInNederland(plusDagen = 0): string {
  const dag = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());
  const datum = new Date(`${dag}T00:00:00Z`);
  datum.setUTCDate(datum.getUTCDate() + plusDagen);
  return datum.toISOString().slice(0, 10);
}

/** De eerste en de laatste dag van de maand die zoveel maanden na deze begint. */
export function maandInNederland(plusMaanden: number): { eerste: string; laatste: string } {
  const [jaar = 0, maand = 1] = dagInNederland().split('-').map(Number);
  const dag = (maanden: number, dagen: number) =>
    new Date(Date.UTC(jaar, maand - 1 + maanden, dagen)).toISOString().slice(0, 10);
  return { eerste: dag(plusMaanden, 1), laatste: dag(plusMaanden + 1, 0) };
}

export const dagUitSpecificatie = (dag: 'vandaag' | 'gisteren'): string => dagInNederland(dag === 'vandaag' ? 0 : -1);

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
