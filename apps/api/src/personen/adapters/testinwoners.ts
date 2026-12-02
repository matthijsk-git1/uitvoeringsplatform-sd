// De testinwoners van de PoC, op één plek (docs/ontwerp/plan-testgegevens-brp-v.md, stap B1; ADR-0025, aanvulling
// 2026-12-02). De gesimuleerde BRP, de tests van de API en de drivers in tests/ lezen deze tabel. De realms in
// infra/keycloak/realms noemen dezelfde accounts en nummers; `testinwoners.test.ts` bewaakt dat.
//
// [Q] V11 is beantwoord, maar nog niet gebouwd: tot stap B2 zijn dit synthetische nummers die de elfproef niet halen
// en dus geen uitgegeven BSN kunnen zijn [A]. In stap B2 komen hier de personen uit de testset van de proefomgeving
// BRP-V (B-030), met per gemeente de gemeentecode.
//
// Geen imports en alleen TypeScript die te strippen is: ook tests/ leest dit bestand, zonder te bouwen.

/** Een testinwoner zoals de gesimuleerde BRP hem kent, met de gemeente waar hij woont en inlogt. */
export interface Testinwoner {
  /** De gemeente, zoals in de naam van de realm en de database. */
  readonly gemeente: string;
  readonly bsn: string;
  readonly voornamen: string;
  readonly achternaam: string;
  /** JJJJ-MM-DD */
  readonly geboortedatum: string;
  readonly straat: string;
  readonly huisnummer: string;
  readonly postcode: string;
  readonly woonplaats: string;
}

/** Per account (de gebruikersnaam in de realm van de gemeente) de testinwoner. */
export const TESTINWONERS = {
  sam: {
    gemeente: 'vlietdorp',
    bsn: '111111111',
    voornamen: 'Sam',
    achternaam: 'Jansen',
    geboortedatum: '1985-02-14',
    straat: 'Voorbeeldstraat',
    huisnummer: '7',
    postcode: '0000 ZZ',
    woonplaats: 'Vlietdorp',
  },
  noor: {
    gemeente: 'vlietdorp',
    bsn: '222222222',
    voornamen: 'Noor',
    achternaam: 'Meijer',
    geboortedatum: '1988-04-12',
    straat: 'Voorbeeldstraat',
    huisnummer: '12',
    postcode: '0000 ZZ',
    woonplaats: 'Vlietdorp',
  },
  lotte: {
    gemeente: 'heuvelstad',
    bsn: '333333333',
    voornamen: 'Lotte',
    achternaam: 'de Vries',
    geboortedatum: '1979-09-30',
    straat: 'Proefweg',
    huisnummer: '3',
    postcode: '0000 XX',
    woonplaats: 'Heuvelstad',
  },
} as const satisfies Readonly<Record<string, Testinwoner>>;

/**
 * Een BSN dat geen gemeente kan kennen: het hoort bij geen testinwoner, staat niet in de testset van de proefomgeving
 * BRP-V (B-030) en haalt de elfproef niet. Een persoon ontstaat alleen bij een melding, en melden kan alleen met een
 * BSN dat de gesimuleerde BRP kent.
 */
export const ONBEKEND_BSN = '999999999';
