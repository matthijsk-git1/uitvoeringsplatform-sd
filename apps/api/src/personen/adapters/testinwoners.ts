// De testinwoners van de PoC, op één plek (docs/ontwerp/plan-testgegevens-brp-v.md, stap B1 en B2; ADR-0025, aanvulling
// 2026-12-02). De gesimuleerde BRP, de integratietests en de drivers in tests/ lezen deze tabel. De realms in
// infra/keycloak/realms noemen dezelfde accounts en nummers; `testinwoners.test.ts` en `scripts/ci/controleer-realms.mjs`
// bewaken dat.
//
// [F] Elke testinwoner is een hele persoon uit de testset van de proefomgeving BRP-V van RvIG (B-030): BSN, naam,
// geboortedatum en adres uit één persoonslijst. Het zijn gefingeerde personen. Hun BSN staat ook in de lijst met
// gereserveerde testnummers van RvIG (B-031) en kan dus nooit in productie voorkomen. Hergebruik mag (B-032). De
// bestanden van RvIG zelf staan niet in de repo; hier staat per persoon het nummer van de persoonslijst.
//
// [F] Een nummer uit de testset staat alleen bij de persoon uit de testset (keuze 2 van het plan). Een test die een
// eigen, verzonnen persoon nodig heeft, zoals de golden cases, neemt een nummer uit `testhulp/bsn.testhulp.ts`.
//
// Geen imports en alleen TypeScript die te strippen is: ook tests/ en scripts/ci lezen dit bestand, zonder te bouwen.

/** De versie van de testset waar de personen uit komen. Een nieuwere versie nemen we bewust over, in een eigen PR. */
export const TESTSET = { bron: 'B-030', versie: '2026-11-01' } as const;

/**
 * Per gemeente de gemeentecode in de testset (ADR-0025, aanvulling 2026-12-02). Vlietdorp en Heuvelstad blijven
 * fictief: de code zegt alleen uit welk deel van de testset hun inwoners komen. Een inwoner van Vlietdorp heeft dus
 * een adres in 's-Gravenhage; dat is een bekende afwijking.
 */
export const GEMEENTECODES = {
  vlietdorp: '0518',
  heuvelstad: '0363',
} as const satisfies Readonly<Record<string, string>>;

/** Een testinwoner zoals de gesimuleerde BRP hem kent, met zijn herkomst en de gemeente waar hij woont en inlogt. */
export interface Testinwoner {
  /** De gemeente, zoals in de naam van de realm en de database. */
  readonly gemeente: string;
  /** Het nummer van de persoonslijst in de testset. */
  readonly persoonslijst: string;
  /** De gemeente van inschrijving in de testset; gelijk aan de gemeentecode van `gemeente`. */
  readonly gemeentecode: string;
  readonly bsn: string;
  readonly voornamen: string;
  /** Voorvoegsel en geslachtsnaam. */
  readonly achternaam: string;
  /** JJJJ-MM-DD */
  readonly geboortedatum: string;
  readonly straat: string;
  /** Huisnummer, met de huisletter erachter als de persoonslijst er een heeft [A]: ons contract heeft één veld. */
  readonly huisnummer: string;
  /** Zoals in de testset: zonder spatie. */
  readonly postcode: string;
  readonly woonplaats: string;
}

/**
 * Per account de testinwoner. Het account is de voornaam van de testpersoon, in kleine letters: de gebruikersnaam in
 * de realm van de gemeente, en de naam waarmee de specificaties hem noemen ("Kees").
 */
export const TESTINWONERS = {
  kees: {
    gemeente: 'vlietdorp',
    persoonslijst: 'Lg01_538',
    gemeentecode: '0518',
    bsn: '999990329',
    voornamen: 'Kees',
    achternaam: 'de Hoop',
    geboortedatum: '1967-04-19',
    straat: 'Groenewegje',
    huisnummer: '135',
    postcode: '2515LR',
    woonplaats: "'s-Gravenhage",
  },
  marieke: {
    gemeente: 'vlietdorp',
    persoonslijst: 'Lg01_566',
    gemeentecode: '0518',
    bsn: '999995236',
    voornamen: 'Marieke',
    achternaam: 'Zaal',
    geboortedatum: '1962-05-20',
    straat: 'Javastraat',
    huisnummer: '219B',
    postcode: '2585AK',
    woonplaats: "'s-Gravenhage",
  },
  anita: {
    gemeente: 'heuvelstad',
    persoonslijst: 'Lg01_288',
    gemeentecode: '0363',
    bsn: '999992958',
    voornamen: 'Anita',
    achternaam: 'van Buren',
    geboortedatum: '1969-12-15',
    straat: 'Bijlmerplein',
    huisnummer: '550',
    postcode: '1102DS',
    woonplaats: 'Amsterdam',
  },
} as const satisfies Readonly<Record<string, Testinwoner>>;

/**
 * Een BSN dat geen gemeente kan kennen: het hoort bij geen testinwoner, staat niet in de testset (B-030) en haalt de
 * elfproef niet. Een persoon ontstaat alleen bij een melding, en melden kan alleen met een BSN dat de gesimuleerde
 * BRP kent. [P] In stap B3 wordt dit een gereserveerd testnummer dat in geen persoonslijst staat (keuze 7).
 */
export const ONBEKEND_BSN = '999999999';
