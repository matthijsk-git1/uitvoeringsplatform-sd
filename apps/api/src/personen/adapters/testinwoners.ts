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
// eigen, verzonnen persoon nodig heeft, zoals de golden cases, neemt een gereserveerd testnummer zonder persoon uit
// `testhulp/bsn.testhulp.ts`.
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
  /** Het voorvoegsel (element 02.30), als de persoonslijst er een heeft. */
  readonly voorvoegsel?: string;
  /** De geslachtsnaam zonder voorvoegsel (element 02.40). */
  readonly geslachtsnaam: string;
  /** De geslachtsaanduiding van de persoonslijst (element 04.10: M, V of O), uitgeschreven. */
  readonly geslacht: 'man' | 'vrouw' | 'onbekend';
  /** JJJJ-MM-DD */
  readonly geboortedatum: string;
  readonly straat: string;
  /** Huisnummer, met de huisletter erachter als de persoonslijst er een heeft: zo tonen we het. */
  readonly huisnummer: string;
  /** Het huisnummer (element 11.20) en de huisletter (element 11.30) los, voor het ketenbericht (R-031). */
  readonly huisnummerGetal: number;
  readonly huisletter?: string;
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
    voorvoegsel: 'de',
    geslachtsnaam: 'Hoop',
    geslacht: 'man',
    geboortedatum: '1967-04-19',
    straat: 'Groenewegje',
    huisnummer: '135',
    huisnummerGetal: 135,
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
    geslachtsnaam: 'Zaal',
    geslacht: 'vrouw',
    geboortedatum: '1962-05-20',
    straat: 'Javastraat',
    huisnummer: '219B',
    huisnummerGetal: 219,
    huisletter: 'B',
    postcode: '2585AK',
    woonplaats: "'s-Gravenhage",
  },
  // De ouders van Kyona (TESTKINDEREN), voor Jeugd (R-039 in docs/context/jeugd/regels.md): gescheiden, elk op een
  // eigen adres. Karolien heeft als enige het gezag, Karel niet.
  karolien: {
    gemeente: 'vlietdorp',
    persoonslijst: 'Lg01_063',
    gemeentecode: '0518',
    bsn: '999999011',
    voornamen: 'Karolien',
    achternaam: 'Kozijn',
    geslachtsnaam: 'Kozijn',
    geslacht: 'vrouw',
    geboortedatum: '1988-04-01',
    straat: 'Turfmarkt',
    huisnummer: '21a',
    huisnummerGetal: 21,
    huisletter: 'a',
    postcode: '2511CA',
    woonplaats: "'s-Gravenhage",
  },
  karel: {
    gemeente: 'vlietdorp',
    persoonslijst: 'Lg01_055',
    gemeentecode: '0518',
    bsn: '999998900',
    voornamen: 'Karel',
    achternaam: 'Kornelissen',
    geslachtsnaam: 'Kornelissen',
    geslacht: 'man',
    geboortedatum: '1980-04-01',
    straat: 'Turfmarkt',
    huisnummer: '21',
    huisnummerGetal: 21,
    postcode: '2511CA',
    woonplaats: "'s-Gravenhage",
  },
  // De ouders van Esmee (TESTKINDEREN), elk op een eigen adres: ze hebben samen het gezag (R-040 van jeugd).
  edwina: {
    gemeente: 'vlietdorp',
    persoonslijst: 'Lg01_126',
    gemeentecode: '0518',
    bsn: '999999904',
    voornamen: 'Edwina',
    achternaam: 'Ederveen',
    geslachtsnaam: 'Ederveen',
    geslacht: 'vrouw',
    geboortedatum: '1989-12-01',
    straat: 'Turfmarkt',
    huisnummer: '51',
    huisnummerGetal: 51,
    postcode: '2511CA',
    woonplaats: "'s-Gravenhage",
  },
  ewald: {
    gemeente: 'vlietdorp',
    persoonslijst: 'Lg01_125',
    gemeentecode: '0518',
    bsn: '999999898',
    voornamen: 'Ewald',
    achternaam: 'Egberts',
    geslachtsnaam: 'Egberts',
    geslacht: 'man',
    geboortedatum: '1972-10-01',
    straat: 'Turfmarkt',
    huisnummer: '49',
    huisnummerGetal: 49,
    postcode: '2511CA',
    woonplaats: "'s-Gravenhage",
  },
  anita: {
    gemeente: 'heuvelstad',
    persoonslijst: 'Lg01_288',
    gemeentecode: '0363',
    bsn: '999992958',
    voornamen: 'Anita',
    achternaam: 'van Buren',
    voorvoegsel: 'van',
    geslachtsnaam: 'Buren',
    geslacht: 'vrouw',
    geboortedatum: '1969-12-15',
    straat: 'Bijlmerplein',
    huisnummer: '550',
    huisnummerGetal: 550,
    postcode: '1102DS',
    woonplaats: 'Amsterdam',
  },
} as const satisfies Readonly<Record<string, Testinwoner>>;

/**
 * Personen uit de testset die geen account hebben: ze loggen niet in, maar de gesimuleerde BRP kent ze. Twee personen
 * met dezelfde voornaam, geslachtsnaam en geboortedatum, elk met een eigen BSN en een eigen adres. De golden cases
 * GC-021 en GC-022 gebruiken dit paar (plan-testgegevens-brp-v.md, stap B4): zonder BSN lijkt de een op de ander, met
 * een BSN zijn het twee personen (R-006).
 */
export const NAAMGENOTEN = {
  paula: {
    gemeente: 'vlietdorp',
    persoonslijst: 'Lg01_475',
    gemeentecode: '0518',
    bsn: '999990500',
    voornamen: 'Paula',
    achternaam: 'Prins',
    geslachtsnaam: 'Prins',
    geslacht: 'vrouw',
    geboortedatum: '1962-05-28',
    straat: 'Looijerstraat',
    huisnummer: '13',
    huisnummerGetal: 13,
    postcode: '2512CK',
    woonplaats: "'s-Gravenhage",
  },
  naamgenoot: {
    gemeente: 'vlietdorp',
    persoonslijst: 'Lg01_763',
    gemeentecode: '0518',
    bsn: '999995406',
    voornamen: 'Paula',
    achternaam: 'Prins',
    geslachtsnaam: 'Prins',
    geslacht: 'vrouw',
    geboortedatum: '1962-05-28',
    straat: 'Binckhorstlaan',
    huisnummer: '7B',
    huisnummerGetal: 7,
    huisletter: 'B',
    postcode: '2516BA',
    woonplaats: "'s-Gravenhage",
  },
} as const satisfies Readonly<Record<string, Testinwoner>>;

/**
 * Kinderen uit de testset. Ze loggen niet in; een ouder handelt voor hen (R-039 in docs/context/jeugd/regels.md). Kyona is
 * het kind van Karolien en Karel en woont bij Karolien. [F] B-030, Lg01_064: "ouders gescheiden, moeder gezag vóór
 * scheiding", met als indicatie gezag dat de tweede ouder het heeft; dat is Karolien. Esmee is het kind van Edwina en Ewald
 * en woont bij Edwina. [F] B-030, Lg01_129: indicatie gezag 12, dus beide ouders, na een kennisgeving van het
 * gezagsregister.
 */
export const TESTKINDEREN = {
  esmee: {
    gemeente: 'vlietdorp',
    persoonslijst: 'Lg01_129',
    gemeentecode: '0518',
    bsn: '999999941',
    voornamen: 'Esmee',
    achternaam: 'Ederveen',
    geslachtsnaam: 'Ederveen',
    geslacht: 'vrouw',
    geboortedatum: '2020-05-01',
    straat: 'Turfmarkt',
    huisnummer: '51',
    huisnummerGetal: 51,
    postcode: '2511CA',
    woonplaats: "'s-Gravenhage",
  },
  kyona: {
    gemeente: 'vlietdorp',
    persoonslijst: 'Lg01_064',
    gemeentecode: '0518',
    bsn: '999999023',
    voornamen: 'Kyona',
    achternaam: 'Kornelissen',
    geslachtsnaam: 'Kornelissen',
    geslacht: 'vrouw',
    geboortedatum: '2019-04-01',
    straat: 'Turfmarkt',
    huisnummer: '21a',
    huisnummerGetal: 21,
    huisletter: 'a',
    postcode: '2511CA',
    woonplaats: "'s-Gravenhage",
  },
} as const satisfies Readonly<Record<string, Testinwoner>>;

/**
 * Een BSN dat geen gemeente kan kennen (keuze 7 van het plan): een gereserveerd testnummer uit de lijst van RvIG
 * (B-031), daar zonder aantekening van gebruik, dat nergens in de testset staat (B-030; in geen enkele kolom, geteld
 * op 2026-12-02). Het haalt de elfproef, dus de API toetst er de weigering van de gemeente mee, niet de vorm. Een
 * persoon ontstaat alleen bij een melding, en melden kan alleen met een BSN dat de gesimuleerde BRP kent.
 */
export const ONBEKEND_BSN = '999998407';

/**
 * Negen cijfers die geen BSN zijn: ze halen de elfproef niet. Het nummer dat RvIG in de lijst met testnummers aanwijst
 * voor een foutsituatie (B-031). Voor een test die een ongeldig nummer aanbiedt: de API weigert de invoer (400).
 */
export const NUMMER_ZONDER_ELFPROEF = '999998620';
