import { Ability } from '@serenity-js/core';

// Poorten van de DSL (ADR-0006, ADR-0016). De DSL kent geen HTTP, browser of database; de
// drivers in ../drivers implementeren deze abilities. Namen en ID's zijn die uit de
// specificatie ("Fatima", "M-1"); de drivers vertalen ze.

export interface Werkvoorraadregel {
  readonly melding: string;
  readonly termijnstatus: string | null;
  readonly uitleg: string;
  /**
   * De uiterste datum van de termijn die loopt (JJJJ-MM-DD): van het onderzoek, of met een aanvraag van de beslissing
   * (R-027); null als die niet te bepalen is (R-001).
   */
  readonly einddatum: string | null;
  /** `beslistermijn` als die loopt (R-027); anders wat de driver weet, of null. */
  readonly termijn: string | null;
  /** Wie nu aan zet is (R-004), zoals `toetser`. */
  readonly wachtOp: string;
  /** Alles wat de regel toont (het antwoord of de rij), voor wat er níet in mag staan. */
  readonly tekst: string;
}

/** Hoeveel dagen het meestal duurde, en binnen hoeveel dagen negen van de tien zaken klaar waren (R-086). */
export interface Duur {
  readonly meestal: number;
  readonly negenVanTien: number;
}

/** Een stap van een team, met de naam van het scherm (R-083). `langstWachtend` is null als er niets ligt. */
export interface StapVanHetTeam {
  readonly stap: string;
  readonly aantal: number;
  readonly langstWachtend: number | null;
  /** Null bij te weinig zaken die klaar zijn (R-086). */
  readonly duurde: Duur | null;
}

/** Een zaak in een stap, de langst wachtende eerst (R-083). */
export interface ZaakInDeStap {
  readonly melding: string;
  readonly dagen: number;
  /** Alles wat er bij de zaak staat, voor wat er níet in mag staan. */
  readonly tekst: string;
}

/** Een zaak in de lijst Afgerond van de consulent (R-004). */
export interface AfgerondeZaak {
  readonly melding: string;
  /** JJJJ-MM-DD. */
  readonly afgerondOp: string;
  readonly wijze: string;
}

export type UitkomstInzien = 'getoond' | 'geweigerd';

export type UitkomstOppakken = 'opgepakt' | 'geweigerd';

/** Het verstrekken van het verslag (R-014): gelukt met het ID en het tijdstip (ISO), of geweigerd met de reden. */
export type UitkomstVerstrekken =
  | { readonly verslag: string; readonly verstrektOp: string }
  | { readonly geweigerd: 'leeg onderwerp'; readonly leeg: readonly string[] }
  | { readonly geweigerd: 'geen instemming' | 'geen toegang' | 'concept veranderd' };

/** Een correctie verwerken met het concept zoals de consulent het opende (R-017, besluit B5). */
export type UitkomstVerwerkenZoalsGeopend = 'afgehandeld' | 'concept veranderd' | 'geweigerd';

/**
 * Wat er in een onderwerp veranderde ten opzichte van de vorige versie (R-017, #273): de inhoud van beide versies bij
 * een verandering, anders null.
 */
export interface VerschilInEenOnderwerp {
  readonly letter: string;
  readonly veranderd: boolean;
  readonly vorige: string | null;
  readonly nieuwe: string | null;
}

export type UitkomstAfhandelen = 'afgehandeld' | 'geweigerd';

export type UitkomstHerverdelen = 'herverdeeld' | 'geweigerd';
/** Een melding naar een ander team (R-010, AUD-017). */
export type UitkomstNaarAnderTeam = 'overgedragen' | 'geweigerd';
/** Afwezigheid vastleggen door de teamleider (R-009, AUD-069). */
export type UitkomstAfwezigheid = 'vastgelegd' | 'geweigerd';
/** Hoeveel meldingen er overgingen, of geweigerd (R-010, C-R06). */
export type UitkomstOverdragen = { readonly overgedragen: number } | 'geweigerd';

/** Een taak bij een melding (ADR-0029), zoals de consulent hem ziet. */
export interface Taak {
  readonly soort: string;
  readonly correctieverzoek: string | null;
  readonly status: 'open' | 'afgehandeld';
  /** Is de consulent die kijkt de eigenaar? */
  readonly vanMij: boolean;
}

/** Het verslag zoals de cliënt het in het portaal leest (R-014). */
export interface VerslagVoorDeInwoner {
  readonly versie: number;
  /** ISO-tijdstip, of alleen de dag (JJJJ-MM-DD) als het portaal alleen de dag toont; de DSL vergelijkt de dag. */
  readonly verstrektOp: string;
  /** De letters van de onderwerpen die ingevuld zijn, of niet van toepassing met een reden. */
  readonly ingevuld: readonly string[];
  /** De laatste reactie van de cliënt op deze versie, of null (R-015). */
  readonly reactie: ReactieOpHetVerslag | null;
}

/** Een reactie op een versie van het verslag (R-015): drie losse antwoorden; wie niets zei, gaf het "niet opgegeven". */
export interface ReactieOpHetVerslag {
  readonly verslag: 'klopt' | 'klopt niet';
  readonly oplossing: 'eens' | 'niet eens' | 'niet opgegeven';
  readonly aanvraag: 'wil aanvragen' | 'ziet af' | 'niet opgegeven';
}

/** Wat de inwoner antwoordt; null is een vraag die hij openliet. Zonder antwoord over het verslag weigert de API. */
export interface Reactieantwoorden {
  readonly verslag: ReactieOpHetVerslag['verslag'] | null;
  readonly oplossing: Exclude<ReactieOpHetVerslag['oplossing'], 'niet opgegeven'> | null;
  readonly aanvraag: Exclude<ReactieOpHetVerslag['aanvraag'], 'niet opgegeven'> | null;
}

export type UitkomstReageren = 'gereageerd' | 'geweigerd';

/** Wat "mijn zaak" in het portaal zegt over het verslag en de aanvraag (R-014, R-016). */
export interface ZaakVoorDeInwoner {
  readonly verwijstNaarHetVerslag: boolean;
  readonly aanvragenMogelijk: boolean;
}

/** Hoe een correctieverzoek is afgehandeld (R-017). */
export interface Correctie {
  readonly status: 'open' | 'verwerkt' | 'niet overgenomen';
  readonly uitleg: string | null;
}

export type Teamrol = 'consulent' | 'teamleider';

// Documenten bij een melding (R-018, R-020; ADR-0030).
export type Documentsoort = 'medisch advies' | 'offerte' | 'persoonlijk plan' | 'overig';
export type Herkomst = 'inwoner' | 'consulent' | 'externe partij';

/** Een bestand zoals iemand het kiest: een naam en de inhoud. Wat het is, beslist de API aan de inhoud (R-018). */
export interface Bestand {
  readonly naam: string;
  readonly inhoud: Uint8Array;
}

export interface NieuwDocument {
  readonly soort: Documentsoort;
  readonly herkomst: Herkomst;
  /** Het veld `onderwerp` van de API; op het scherm "Omschrijving van het document". */
  readonly omschrijving: string;
  readonly bestand: Bestand;
}

/** Toevoegen (R-018): gelukt met het ID van het document, of geweigerd met de reden. */
export type UitkomstToevoegen =
  { readonly document: string } | { readonly geweigerd: 'geen PDF, JPEG of PNG' | 'geen toegang' };

/** Een document zoals de consulent het in de lijst bij de melding ziet. */
export interface DocumentBijDeMelding {
  readonly document: string;
  readonly soort: Documentsoort;
  readonly herkomst: Herkomst;
  readonly zichtbaarVoorDeInwoner: boolean;
  /**
   * De bewaring die het document van zijn zaak overneemt (R-034): null zonder categorie. Alleen de API-driver leest
   * haar; de scenario's erover draaien alleen via de API.
   */
  readonly bewaring?: { readonly categorie: string; readonly vroegsteDagVanVernietigen: string } | null;
}

export type UitkomstVrijgeven = 'vrijgegeven' | 'geweigerd';

// Het contactmoment (R-019; ADR-0032).
export type Contactkanaal = 'telefoon' | 'balie' | 'e-mail';

/**
 * Bij wie het contactmoment hoort: bij niemand (anoniem), bij een inwoner uit de specificatie, of bij iemand die de
 * gemeente niet kent. Het BSN kent alleen de driver.
 */
export type ContactmomentBij = 'niemand' | 'een onbekende' | { readonly inwoner: string };

export interface NieuwContactmoment {
  readonly kanaal: Contactkanaal;
  /** Het enige onderwerp dat een contactmoment kan hebben (R-VB2). */
  readonly onderwerp: 'algemene voorziening';
  readonly bij: ContactmomentBij;
}

/** Vastleggen (R-019): gelukt met wat de consulent terugkrijgt, of geweigerd. */
export type UitkomstVastleggen =
  | {
      readonly contactmoment: string;
      readonly kanaal: string;
      readonly onderwerp: string;
      /** ISO-tijdstip van het contactmoment. */
      readonly tijdstip: string;
      readonly aanEenInwoner: boolean;
      /** Of wat de consulent terugkrijgt, zegt wie de inwoner is; dat hoort nooit (CM1, CM5). */
      readonly noemtWie: boolean;
    }
  | 'geweigerd';

/** Registreren als melding (GC-034): gelukt met de melding en haar meldingsdatum (JJJJ-MM-DD), of geweigerd. */
export type UitkomstRegistreren = { readonly melding: string; readonly meldingsdatum: string } | 'geweigerd';

// Beheer van teams en medewerkers (R-023; ADR-0035). Een team heet bij zijn naam uit de specificatie ("Team Noord");
// een nieuwe medewerker heeft geen naam in de specificatie en heet bij het ID dat de driver hem gaf.

/** Waarom een beheerhandeling niet doorging: een vaste reden van de API (BEHEERFOUTEN), niet gevonden, of geen beheerder. */
export type Beheerweigering =
  | 'naam ongeldig'
  | 'al lid'
  | 'geen lid'
  | 'medewerker bestaat al'
  | 'nog werk in dit team'
  | 'laatste teamleider'
  | 'team zonder teamleider'
  | 'dag in het verleden'
  | 'niet gevonden'
  | 'eigen voorstel'
  | 'geen beheerder';

export type UitkomstBeheer = 'gelukt' | { readonly geweigerd: Beheerweigering };

/** Een lid van een team zoals de beheerder of de teamleider het ziet: de weergavenaam (of null zonder naam) en de rol. */
export interface LidOpNaam {
  readonly naam: string | null;
  readonly rol: Teamrol;
}

/** Een team van dit scenario zoals de beheerder het ziet (BH9). */
export interface TeamVoorDeBeheerder {
  readonly team: string;
  readonly leden: readonly LidOpNaam[];
}

/** Wat de beheerder van de inrichting van de eigen gemeente ziet, voor zover de specificatie ernaar kijkt (R-050; AUD-014). */
export interface InrichtingVanDeGemeente {
  /** Of een collega een besluit van de Wmo toetst voordat het wordt vastgesteld (R-029). */
  readonly toets: 'altijd' | 'nooit';
  /** De functie onder een besluit van de Wmo (R-030). */
  readonly ondertekenaarWmo: string | null;
}

/**
 * Een wijziging van een team zoals de beheerder haar op de pagina van het team ziet (AUD-075). `lid` en `door` zijn namen uit de
 * specificatie, of "een ander". Van wat geen lidmaatschap is, alleen dat het iets anders was.
 */
export interface Teamwijziging {
  readonly wat: 'lid toegevoegd' | 'lidmaatschap beëindigd' | 'iets anders';
  readonly lid: string | null;
  readonly rol: string | null;
  readonly door: string;
  /** Of er bij wie het deed een naam staat, en geen ID (GC-291). */
  readonly opNaam: boolean;
}

/** Een eigen team van de teamleider met de consulenten op naam (ADR-0034); null is een consulent zonder naam. */
export interface EigenTeam {
  readonly team: string;
  readonly consulenten: readonly (string | null)[];
}

export interface CliëntVanDeZaak {
  readonly naam: string | null;
  readonly geboortedatum: string | null;
}

/** Eén melding zoals de consulent haar bij het voorbereiden ziet (R-011, R-013): de zaak in de werkplek. */
export interface ZaakVoorDeConsulent {
  /** Van wie de zaak is (R-052): naam en geboortedatum (JJJJ-MM-DD), elk null als de gemeente ze niet kent. */
  readonly cliënt: CliëntVanDeZaak;
  readonly hulpvraag: string | null;
  /** De uiterste datum van het onderzoek (JJJJ-MM-DD), of null als die niet te bepalen is (R-001). */
  readonly einddatum: string | null;
  /** De dag (JJJJ-MM-DD) waarop het onderzoek is uitgevoerd, en of dat binnen de termijn was (R-013). */
  readonly onderzoek: { readonly dag: string | null; readonly binnenTermijn: 'ja' | 'nee' | null };
  /** Alles wat de zaak laat zien, als tekst: om te toetsen dat er niets van een andere melding in staat (GC-052). */
  readonly tekst: string;
  /** De kaart "Bewaren en vernietigen" (R-034): null als de zaak geen categorie heeft. */
  readonly bewaring: BewaringVanDeZaak | null;
}

// --- Bewaren en vernietigen (R-034 tot en met R-036; ADR-0040, ADR-0041; bewaren-en-vernietigen.feature) ---

/** De bewaring van een zaak met een categorie: het nummer uit het selectiebesluit en de datums als JJJJ-MM-DD. */
export interface BewaringVanDeZaak {
  readonly categorie: string;
  readonly grondslag: string;
  readonly laatsteWijziging: string;
  readonly vroegsteDagVanVernietigen: string;
}

/** Eén zaak op de vernietigingslijst van de teamleider (R-035), bij haar nummer zoals de gemeente het kent. */
export interface ZaakOpDeVernietigingslijst extends BewaringVanDeZaak {
  readonly zaak: string;
  readonly stand: 'wacht op controle' | 'akkoord';
  /** Alles wat de lijst over de zaak laat zien, als tekst: om te toetsen dat er geen inhoud van de zaak in staat. */
  readonly tekst: string;
}

export type UitkomstOordeel = 'vastgelegd' | 'geweigerd';

/** Een uitzondering van vernietigen zoals het overzicht van de teamleider haar toont (R-035, GC-267). */
export interface UitzonderingVanDeZaak {
  /** JJJJ-MM-DD. */
  readonly totEnMet: string;
  readonly reden: string;
}

/** De vaste zin in het portaal (R-034, ST8): hoe lang en op grond waarvan, en of er een datum bij staat. */
export interface BewaartermijnVoorDeInwoner {
  readonly jaren: number;
  readonly grondslag: string;
  readonly noemtEenDatum: boolean;
}

/** Een afgeronde zaak uit het verleden, als testgegeven: haar nummer bij de gemeente en de dag van de laatste wijziging. */
export interface ZaakUitHetVerleden {
  readonly zaak: string;
  readonly laatsteWijziging: string;
}

/** Wat het beheercommando dat vernietigt deed (R-036): hoe het eindigde en wat het op het scherm zette. */
export interface Vernietigingsrun {
  readonly status: number;
  readonly uitvoer: string;
}

/** De verklaring van vernietiging (R-036), met alles wat erin staat als tekst. */
export interface Verklaring {
  readonly categorie: string;
  readonly akkoordDoor: string;
  readonly tekst: string;
}

/** Een auditregel over een zaak, met het soort actor zoals de audit het vastlegt (`medewerker`, `beheer`, ...). */
export interface AuditregelOverDeZaak {
  readonly handeling: string;
  readonly doel: string;
  readonly actortype: string;
  readonly tijdstip: Date;
}

// --- De toewijzing naar de aanbieder (R-031 tot en met R-033; ADR-0038; toewijzing-naar-aanbieder.feature) ---

/** Een open taak `retourbericht` in Mijn taken (R-032): waarom ze ontstond, en alles wat de consulent erbij leest. */
export interface RetourtaakInMijnTaken {
  readonly aanleiding: 'afgekeurd' | 'uitgebleven' | 'niet verzonden';
  readonly retourcodes: readonly string[];
  readonly tekst: string;
}

/** Opnieuw versturen vanuit de taak (R-033): gelukt, of geweigerd (de melding is er voor deze consulent niet). */
export type UitkomstOpnieuwVersturen = 'opnieuw verstuurd' | 'geweigerd';

/** Wat de nagebootste keten met de berichten van een aanvraag doet (ADR-0038, optie 5A; migratie 0033). */
export type Ketengedrag = 'goedkeuren' | 'afkeuren' | 'geen antwoord' | 'transportfout';

/** Eén bericht voor de aanbieder in de uitgaande wachtrij, met wat de verzender ermee deed. */
export interface BerichtVoorDeAanbieder {
  readonly soort: string;
  /** De identificatie van het bericht (TR056). */
  readonly kenmerk: string;
  readonly aanleiding: 'bekendmaking' | 'opnieuw versturen';
  /** De XML zoals ze in de wachtrij staat. */
  readonly inhoud: string;
  readonly pogingen: readonly ('aangenomen' | 'transportfout')[];
  readonly retour: 'goedgekeurd' | 'afgekeurd' | null;
}

/** De toewijzing bij een beschikking, met haar berichten, de oudste eerst. */
export interface ToewijzingInDeWachtrij {
  readonly toewijzingsnummer: number;
  readonly aanbieder: string;
  readonly berichten: readonly BerichtVoorDeAanbieder[];
}

/** Waar een stap op wacht bij het laatste bericht van een toewijzing. */
export type Verzendmoment = 'een transportfout' | 'verzonden' | 'retour verwerkt' | 'een taak';

/** Een auditregel over de toewijzing of een bericht ervan; `door` is een naam uit de specificatie of `het systeem`. */
export interface AuditregelOverDeToewijzing {
  readonly handeling: string;
  readonly doel: string;
  readonly door: string;
}

/** Wat een consulent of teamleider op het platform doet, via de API of via de werkplek. */
// --- Aanvragen en beschikken (R-025 tot en met R-030; ADR-0037; aanvragen-en-beschikken.feature) ---

/**
 * Een aanvraag die is vastgelegd, met haar ID, de aanvraagdatum en de uiterste datum van de beslissing (JJJJ-MM-DD), of
 * waarom niet: de vaste reden van de API, `al aangevraagd` bij een tweede aanvraag, of `niet gevonden` als de melding
 * er voor deze gebruiker niet is.
 */
export type UitkomstAanvragen =
  | { readonly aanvraag: string; readonly aanvraagdatum: string; readonly uitersteDatum: string }
  | { readonly geweigerd: string };

/** De aanvraag zoals de cliënt haar bij "mijn zaak" ziet. */
export interface EigenAanvraag {
  readonly aanvraagdatum: string;
  readonly voorziening: string;
  /** De dag waarop het besluit per post is verstuurd (JJJJ-MM-DD); null als dat niet zo is. */
  readonly besluitVerstuurdOp: string | null;
  /** De dag waarop de inwoner de aanvraag introk (JJJJ-MM-DD); null als dat niet zo is. */
  readonly ingetrokkenOp: string | null;
  /** Uiterlijk wanneer de gemeente beslist (JJJJ-MM-DD), met het uitstel erbij (R-089); null als het scherm die dag niet noemt. */
  readonly uitersteDatum: string | null;
}

/** Het bericht `reactie gevraagd` zoals de inwoner het leest (R-089). */
export interface ReactievraagVoorDeInwoner {
  readonly afwijking: string;
  readonly uiterlijk: string;
}

/** Waarheen de gemeente de zaak doorstuurde, op welke dag (JJJJ-MM-DD) en waarom (R-091). */
export interface Doorsturing {
  readonly naar: string;
  readonly op: string;
  readonly reden: string;
}

/** Waarom de consulent de zaak sluit (R-092). */
export type Sluitwijze = { readonly reden: 'wil niet verder'; readonly dag: string } | { readonly reden: 'overleden' };

/** Het bericht `zaak gesloten` zoals de inwoner het leest (R-092): wanneer, waarom en wat er nog kan. */
export interface SluitingVoorDeInwoner {
  readonly geslotenOp: string;
  readonly reden: string;
  readonly daarna: string;
}

/** Het bericht `aanvulling gevraagd` zoals de inwoner het leest (R-090): wat er ontbreekt, en tot en met wanneer (JJJJ-MM-DD). */
export interface AanvulvraagVoorDeInwoner {
  readonly stukken: readonly string[];
  readonly uiterlijk: string;
}

/** Het bericht `ontvangstbevestiging aanvraag` zoals de inwoner het leest. */
export interface BevestigingVanDeAanvraag {
  readonly bericht: string;
  readonly voorziening: string;
  readonly uitersteDatum: string;
}

/** Het bericht `beschikking` zoals de inwoner het leest; `tekst` is alles wat hij kreeg (het antwoord of het scherm). */
export interface BeschikkingVoorDeInwoner {
  readonly bericht: string;
  readonly dagtekening: string;
  readonly besluit: string;
  readonly motivering: string;
  readonly rechtsmiddelen: string;
  readonly ondertekening: string;
  readonly tekst: string;
}

/** De stand van de conceptbeschikking zoals de consulent haar ziet, met de reden als ze is teruggestuurd. */
export interface Conceptstand {
  readonly stand: string | null;
  readonly teruggestuurdMet: string | null;
}

/**
 * Een handeling op de conceptbeschikking: de stand erna, of waarom niet. `geweigerd` is de vaste reden van de API,
 * `geen rol` zonder de rol of `niet gevonden`; `ontbreekt` noemt de delen die nog leeg zijn.
 */
export type UitkomstBesluit =
  { readonly stand: string } | { readonly geweigerd: string; readonly ontbreekt: readonly string[] };

export interface BesluitInDeLijst {
  readonly melding: string;
  readonly uitersteDatum: string;
  readonly stand: string;
}

/** Een afwijzing omdat de inwoner het zelf of met anderen oplost (R-088); `metGrond: false` laat de grond leeg. */
export interface Afwijzingsconcept {
  readonly motivering: string;
  readonly metGrond: boolean;
  readonly steuntOpAfwijkendeGegevens: boolean;
}

/** Wat de toetser of besluitvormer bij één besluit ziet; `tekst` is alles wat hij kreeg. */
export interface BesluitVoorDeToets {
  readonly voorziening: string;
  readonly aanvraagdatum: string;
  /** De versie van het laatst verstrekte verslag, of null als er geen is. */
  readonly verslagversie: number | null;
  readonly motivering: string | null;
  readonly tekst: string;
}

/** Wat de beheerder deze maand bij één formulier ziet (R-087). */
export interface Formuliergebruik {
  begonnen: number;
  nietOpgeslagen: number;
  /** Het onderdeel waar het vaakst iemand stopte. */
  stoptBij: string | null;
}

/** De controles die een scenario aanzet (R-078) of voorstelt uit te zetten (R-079). */
export type Controlewoord = 'toets' | 'alleen-voor-jezelf';
/** Waar een voorstel over gaat: een controle (R-079), of het hele beleid voor bijzondere bijstand (R-080). */
export type Voorstelonderwerp = Controlewoord | 'beleid';

/** Wat de beheerder over het laatste voorstel ziet; de reden alleen bij afwijzen (R-079). */
export interface VoorstelVoorDeBeheerder {
  readonly status: 'open' | 'goedgekeurd' | 'afgewezen' | 'ingetrokken';
  readonly reden: string | null;
}

/** Een voorstel op de lijst van de goedkeurder: wie het doet (de voornaam) en waarom. */
export interface OpenVoorstel {
  readonly door: string;
  readonly waarom: string;
}

export abstract class WerkMetHetPlatform extends Ability {
  /** Aanmelden, zoals de medewerker de werkplek opent (in de browser: inloggen; de werkvoorraad is het startscherm). */
  abstract meldAan(): Promise<void>;
  abstract werkvoorraad(peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]>;
  /** De eigen meldingen die de laatste zes weken zijn afgerond (R-004). */
  abstract afgerondeZaken(): Promise<readonly AfgerondeZaak[]>;
  /** De teamwerkvoorraad van een teamleider (ADR-0020). */
  abstract teamwerkvoorraad(peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]>;
  /** Als teamleider: per stap hoeveel zaken van dit team er liggen (R-083). */
  abstract stappenVanHetTeam(team: string, peildatum: string | undefined): Promise<readonly StapVanHetTeam[]>;
  abstract zakenInDeStap(
    team: string,
    stap: string,
    peildatum: string | undefined,
  ): Promise<readonly ZaakInDeStap[] | 'geweigerd'>;
  /** Als teamleider: of het scherm bij deze melding zegt dat ze door de wijk bij dit team ligt (R-082). */
  abstract ligtDoorDeWijkBijHetTeam(melding: string): Promise<boolean>;
  abstract bekijkMelding(melding: string): Promise<UitkomstInzien>;
  /** De zaak van één melding (R-011, R-013), of geweigerd (ADR-0020); optioneel met een peildatum (ADR-0015). */
  abstract zaak(melding: string, peildatum: string | undefined): Promise<ZaakVoorDeConsulent | 'geweigerd'>;
  abstract pakOp(melding: string): Promise<UitkomstOppakken>;
  /** De status zoals de consulent die ziet bij het inzien van de melding. */
  abstract statusVan(melding: string): Promise<string>;
  /** Het concept van het verslag met deze onderwerpen ingevuld (R-012); de andere blijven leeg. */
  abstract vulVerslagIn(melding: string, letters: readonly string[]): Promise<void>;
  abstract verstrekVerslag(melding: string): Promise<UitkomstVerstrekken>;
  /** Verwerkt het verzoek: een nieuwe versie waarin één onderwerp is aangepast (R-017). */
  abstract verwerkCorrectie(melding: string, correctie: string): Promise<UitkomstAfhandelen>;
  abstract neemCorrectieNietOver(melding: string, correctie: string, uitleg: string): Promise<UitkomstAfhandelen>;
  abstract takenBij(melding: string): Promise<readonly Taak[]>;
  /**
   * Hoeveel open taken `overdracht` bij de melding er in Mijn taken staan (W7; ADR-0029, aanvulling 2026-12-05). Mijn
   * taken raadpleegt alleen de meldingen die ze toont; een melding zonder open taak raadpleegt ze dus niet.
   */
  abstract openOverdrachtenInMijnTaken(melding: string): Promise<number>;
  /** Per open overdracht van de melding in Mijn taken: de naam van de vorige consulent, of `null` als er geen is. */
  abstract vorigeConsulentenInMijnTaken(melding: string): Promise<readonly (string | null)[]>;
  /** Hoeveel open taken over een mogelijke dubbele persoon er bij de melding staan in Mijn taken (R-006). */
  abstract mogelijkeDubbelen(melding: string): Promise<number>;
  /** Vergelijkt, en legt dan vast dat het iemand anders is. Geeft wat de consulent van de vergelijking zag (R-006, AUD-076). */
  abstract legGeenDubbeleVast(melding: string, reden: RedenGeenDubbele): Promise<VergelekenPersonen>;
  /** Wat er veranderde in een versie ten opzichte van de vorige, per onderwerp; geweigerd: versie 1 of geen toegang. */
  abstract verschillenIn(melding: string, versie: number): Promise<readonly VerschilInEenOnderwerp[] | 'geweigerd'>;
  /** Het verslag openen, zoals in de werkplek: de driver onthoudt het concept zoals de consulent het toen zag (B5). */
  abstract openVerslag(melding: string): Promise<void>;
  /** Verstrekken met het concept zoals de consulent het bij `openVerslag` zag (R-014, besluit B5). */
  abstract verstrekZoalsGeopend(melding: string): Promise<UitkomstVerstrekken>;
  /** Een correctie verwerken met het concept zoals de consulent het bij `openVerslag` zag (R-017, besluit B5). */
  abstract verwerkCorrectieZoalsGeopend(melding: string, correctie: string): Promise<UitkomstVerwerkenZoalsGeopend>;
  /** De laatste reactie van de cliënt op de nieuwste verstrekte versie van het verslag, of null (R-015, ADR-0029). */
  abstract reactieOpDeNieuwsteVersie(melding: string): Promise<ReactieOpHetVerslag | null>;
  /** Een melding naar een ander team van hetzelfde domein brengen, met een reden (R-010, AUD-017). */
  abstract draagAanAnderTeamOver(melding: string, team: string, reden: string | null): Promise<UitkomstNaarAnderTeam>;
  /**
   * Afwezigheid van een consulent vastleggen zonder laatste dag, en later die laatste dag (R-009, AUD-069). `team` is null voor het team
   * dat de meldingen uit het portaal krijgt.
   */
  abstract legAfwezigheidVast(
    team: string | null,
    medewerker: string,
    vanaf: 'vandaag' | 'gisteren',
  ): Promise<UitkomstAfwezigheid>;
  abstract legLaatsteDagVast(team: string | null, medewerker: string, dag: 'vandaag' | 'gisteren'): Promise<void>;
  /** Een melding bij een andere consulent leggen, met een reden en zo nodig een toelichting (R-010). */
  abstract herverdeel(
    melding: string,
    naar: string,
    reden: string | null,
    toelichting: string | null,
  ): Promise<UitkomstHerverdelen>;
  /**
   * Het werk van een consulent in een team in één keer overdragen aan een andere consulent in dat team, met een reden
   * en zo nodig een toelichting (R-010, C-R06; ADR-0027). Alles wat niet is afgerond, gaat over.
   */
  abstract draagWerkOver(
    team: string,
    van: string,
    naar: string,
    reden: string | null,
    toelichting: string | null,
  ): Promise<UitkomstOverdragen>;
  /** Een document bij de melding; de inwoner ziet het pas na het vrijgeven (R-018). */
  abstract voegDocumentToe(melding: string, document: NieuwDocument): Promise<UitkomstToevoegen>;
  /** De documenten bij de melding, of geweigerd: geen toegang (R-018, ADR-0020). */
  abstract documentenBij(melding: string): Promise<readonly DocumentBijDeMelding[] | 'geweigerd'>;
  /** Eén keer, en niet terug te draaien (R-018). */
  abstract geefDocumentVrij(melding: string, document: string): Promise<UitkomstVrijgeven>;
  /** Een vraag die geen melding is, anoniem of bij een inwoner die de gemeente kent (R-019). */
  abstract legContactmomentVast(contactmoment: NieuwContactmoment): Promise<UitkomstVastleggen>;
  /** Het contactmoment was al een melding (GC-034); één keer, en niet bij een anoniem contactmoment. */
  abstract registreerAlsMelding(contactmoment: string): Promise<UitkomstRegistreren>;
  /**
   * De eigen teams van een teamleider met de consulenten op naam; alleen de teams van dit scenario (ADR-0034). Zonder
   * de rol teamleider geweigerd (T6).
   */
  abstract mijnTeams(): Promise<readonly EigenTeam[] | 'geweigerd'>;
  /** Als beheerder: de teams van de gemeente met de leden op naam en rol; alleen de teams van dit scenario (BH9). */
  abstract teamsVanDeGemeente(): Promise<readonly TeamVoorDeBeheerder[]>;
  /** Als beheerder: wat er aan dit team het laatst veranderde, de laatste eerst (AUD-075). */
  abstract laatsteWijzigingen(team: string): Promise<readonly Teamwijziging[]>;
  /** Als beheerder: hoe de eigen gemeente is ingericht (AUD-014). */
  abstract inrichting(): Promise<InrichtingVanDeGemeente>;
  /** Als beheerder: de functie die nu (0 dagen) een besluit van de Wmo ondertekent, of die precies op die dag begint; null als er dan niets ingaat (R-074). */
  abstract ondertekenaarVanDeWmo(overDagen: number): Promise<string | null>;
  /** Een andere functie onder een besluit van de Wmo, over zoveel dagen; het mandaatbesluit blijft gelijk. */
  abstract wijzigOndertekeningVanDeWmo(functie: string, overDagen: number): Promise<UitkomstBeheer>;
  /** Trekt in wat er over zoveel dagen zou ingaan. */
  abstract trekOndertekeningVanDeWmoIn(overDagen: number): Promise<UitkomstBeheer>;
  /** Als beheerder: de namen van de aanbieders in het aanbod van de eigen gemeente (R-075). */
  abstract aanbiedersInHetAanbod(): Promise<readonly string[]>;
  abstract voegAanbiederToe(naam: string, agbCode: string): Promise<UitkomstBeheer>;
  /** De productcode die nu (0 dagen) voor deze voorziening geldt, of die precies op die dag ingaat; null als er dan niets ingaat. */
  abstract productcodeVan(voorziening: string, overDagen: number): Promise<string | null>;
  /** Een andere productcode voor deze voorziening, over zoveel dagen; de aanbieder en de categorie blijven gelijk. */
  abstract wijzigProductcode(voorziening: string, code: string, overDagen: number): Promise<UitkomstBeheer>;
  /** Trekt in wat er over zoveel dagen voor deze voorziening zou ingaan. */
  abstract trekProductwijzigingIn(voorziening: string, overDagen: number): Promise<UitkomstBeheer>;
  /** Als beheerder: hoe dit team nu (0 dagen) verdeelt, of wat er precies op die dag ingaat; null als er dan niets ingaat (R-076). */
  abstract verdelingVan(team: string, overDagen: number): Promise<Verdeelwoord | null>;
  /** Laat dit team over zoveel dagen op aantal zaken verdelen; null is het team dat de meldingen uit het portaal krijgt. */
  abstract verdeelOpAantalZaken(team: string | null, overDagen: number): Promise<UitkomstBeheer>;
  /** Trekt in wat er over zoveel dagen voor dit team zou ingaan. */
  abstract trekVerdelingIn(team: string, overDagen: number): Promise<UitkomstBeheer>;
  /** Als beheerder: de wijk van de scenario's hoort over zoveel dagen bij dit team (R-082). */
  abstract koppelWijkAanTeam(team: string, overDagen: number): Promise<UitkomstBeheer>;
  /** Als beheerder: laat tellen of de schermen gebruikt worden, of niet meer (R-087). */
  abstract zetTellenVanGebruik(aan: boolean): Promise<UitkomstBeheer>;
  /** Als beheerder: wat er deze maand bij het contactmoment staat, zodra `klaar` klopt; null als er niets geteld is. */
  abstract gebruikVanHetContactmoment(
    klaar: (gebruik: Formuliergebruik | null) => boolean,
  ): Promise<Formuliergebruik | null>;
  /** Als consulent: het scherm Contactmoment openen, een kanaal kiezen en weggaan zonder vast te leggen. */
  abstract beginAanEenContactmoment(): Promise<void>;
  /** Als beheerder: vanaf hoeveel dagen het onderzoek nu (0 dagen) op "let op" staat, of wat er precies op die dag ingaat; anders null (R-077). */
  abstract signaalgrensVanHetOnderzoek(overDagen: number): Promise<number | null>;
  abstract wijzigSignaalgrensVanHetOnderzoek(dagen: number, overDagen: number): Promise<UitkomstBeheer>;
  /** Trekt in wat er over zoveel dagen zou ingaan. */
  abstract trekSignaalgrensVanHetOnderzoekIn(overDagen: number): Promise<UitkomstBeheer>;
  /** Als beheerder: of deze controle nu (0 dagen) aan staat, of precies op die dag aan of uit gaat; anders null (R-078). */
  abstract controleStaatAan(controle: Controlewoord, overDagen: number): Promise<boolean | null>;
  abstract zetControleAan(controle: Controlewoord, overDagen: number): Promise<UitkomstBeheer>;
  /** Als beheerder: voorstellen om deze controle over zoveel dagen uit te zetten (R-079). */
  abstract stelUitzettenVoor(controle: Controlewoord, overDagen: number, waarom: string): Promise<UitkomstBeheer>;
  /** Als beheerder: nieuw beleid voor bijzondere bijstand voorstellen met deze draagkracht in procenten, voor één maand (R-080). */
  abstract stelBeleidVoor(draagkracht: number, overMaanden: number, waarom: string): Promise<UitkomstBeheer>;
  /** De draagkracht in procenten die voor die maand is vastgelegd, of null als er geen beleid is. */
  abstract draagkrachtInHetBeleid(overMaanden: number): Promise<number | null>;
  abstract laatsteVoorstel(onderwerp: Voorstelonderwerp): Promise<VoorstelVoorDeBeheerder | null>;
  abstract trekVoorstelIn(onderwerp: Voorstelonderwerp): Promise<UitkomstBeheer>;
  /** Als goedkeurder: wat er hierover op een oordeel wacht, of null. */
  abstract openVoorstel(onderwerp: Voorstelonderwerp): Promise<OpenVoorstel | null>;
  abstract keurVoorstelGoed(onderwerp: Voorstelonderwerp): Promise<UitkomstBeheer>;
  abstract wijsVoorstelAf(onderwerp: Voorstelonderwerp, reden: string): Promise<UitkomstBeheer>;
  /** Als teamleider: hoe dit eigen team vandaag verdeelt. */
  abstract verdelingVanEigenTeam(team: string): Promise<Verdeelwoord>;
  /** Een team aanmaken; het ID maakt het systeem (BH1). Een lege naam is "zonder naam". */
  abstract maakTeam(team: string): Promise<UitkomstBeheer>;
  abstract hernoemTeam(team: string, nieuweNaam: string): Promise<UitkomstBeheer>;
  abstract voegLidToe(team: string, medewerker: string, rol: Teamrol): Promise<UitkomstBeheer>;
  /** Nieuwe meldingen vanaf nu bij dit team laten binnenkomen (R-023, AUD-017). */
  abstract laatNieuweMeldingenBinnenkomen(team: string): Promise<UitkomstBeheer>;
  /** Alleen een lidmaatschap eindigt; de medewerker blijft bestaan (BH8). */
  abstract beeindigLidmaatschap(team: string, medewerker: string, rol: Teamrol): Promise<UitkomstBeheer>;
  /** Een nieuwe medewerker met een vers ID in de vorm van een account-ID (BH4); geeft dat ID, of de weigering. */
  abstract voegMedewerkerToe(
    naam: string,
  ): Promise<{ readonly medewerker: string } | { readonly geweigerd: Beheerweigering }>;
  abstract wijzigNaamVanMedewerker(medewerker: string, naam: string): Promise<UitkomstBeheer>;
  // Aanvragen en beschikken (R-025 tot en met R-030). Een besluit heet bij het ID van zijn aanvraag.
  /** Registreert een aanvraag die per post binnenkwam, ontvangen vandaag of (om de weigering te toetsen) morgen. */
  abstract registreerAanvraag(
    melding: string,
    voorziening: string,
    ontvangen: 'vandaag' | 'morgen',
  ): Promise<UitkomstAanvragen>;
  /** Slaat een versie van het concept op: een toekenning met alle delen, met deze motivering of (null) zonder. */
  abstract bereidToekenningVoor(melding: string, motivering: string | null): Promise<void>;
  /** Slaat een versie van het concept op: een afwijzing (R-088). */
  abstract bereidAfwijzingVoor(melding: string, afwijzing: Afwijzingsconcept): Promise<void>;
  /** Vraagt de inwoner om een reactie op gegevens die afwijken, uiterlijk op deze dag (R-089). */
  abstract vraagReactie(melding: string, vraag: ReactievraagVoorDeInwoner): Promise<void>;
  /** Legt vast wat de inwoner op deze dag per telefoon zei (R-089). */
  abstract legReactieVast(melding: string, dag: string, inhoud: string): Promise<void>;
  /** De inwoner stemde op de eerste dag per e-mail in met uitstel; geeft de nieuwe uiterste datum van de beslissing (R-089). */
  abstract legUitstelVast(melding: string, eersteDag: string, laatsteDag: string): Promise<string>;
  /** Vraagt de inwoner om wat er nog ontbreekt bij de aanvraag (R-090). */
  abstract vraagAanvulling(melding: string, vraag: AanvulvraagVoorDeInwoner): Promise<void>;
  /** Legt vast dat het enige gevraagde stuk op deze dag per e-mail binnenkwam (R-090). */
  abstract legAanvullingVast(melding: string, dag: string): Promise<void>;
  /** Slaat een concept op om de aanvraag niet te behandelen; of waarom dat niet past (R-090). */
  abstract bereidNietBehandelenVoor(melding: string, motivering: string): Promise<UitkomstBesluit>;
  abstract biedConceptAan(melding: string): Promise<UitkomstBesluit>;
  abstract conceptbeschikking(melding: string): Promise<Conceptstand>;
  /** De lijst Besluiten; alleen de meldingen van dit scenario. */
  abstract besluiten(): Promise<readonly BesluitInDeLijst[]>;
  abstract bekijkBesluit(aanvraag: string): Promise<BesluitVoorDeToets | 'geweigerd'>;
  abstract keurGoed(aanvraag: string): Promise<UitkomstBesluit>;
  /** Stuurt terug met een reden; null is zonder reden. */
  abstract stuurTerug(aanvraag: string, reden: string | null): Promise<UitkomstBesluit>;
  /** Stelt vast; de stand zegt of de beschikking daarmee ook is bekendgemaakt, of nog op de post moet (R-030). */
  abstract stelVast(aanvraag: string): Promise<UitkomstBesluit>;
  /** Opent de brief met de vastgestelde beschikking en legt vast dat hij op deze dag op de post ging; geeft de brief. */
  abstract verstuurBeschikkingPerPost(melding: string, dag: string): Promise<string>;
  /** Legt vast dat de inwoner de aanvraag op deze dag per telefoon introk (R-048). */
  abstract trekAanvraagIn(melding: string, dag: string): Promise<void>;
  /** Legt vast dat de melding of aanvraag naar een andere gemeente is doorgestuurd; of waarom dat niet kan (R-091). */
  abstract stuurDoor(melding: string, doorsturing: Doorsturing): Promise<UitkomstBesluit>;
  /** Sluit de zaak zonder besluit (R-092). Een dag hoort alleen bij `wil niet verder`: toen liet de inwoner het per telefoon weten. */
  abstract sluitZaak(melding: string, waarom: Sluitwijze): Promise<void>;
  /** Opent een gesloten zaak weer (R-092). */
  abstract heropenZaak(melding: string): Promise<void>;
  /** Opent de beschikking en laat haar open staan; wat er daarna verandert, staat niet op dat scherm. */
  abstract openOmVastTeStellen(aanvraag: string): Promise<void>;
  /** Vaststellen en bekendmaken vanaf het scherm van `openOmVastTeStellen`, zonder opnieuw te openen. */
  abstract stelVastVanafHetOpenScherm(aanvraag: string): Promise<UitkomstBesluit>;
  // De toewijzing naar de aanbieder (toewijzing-naar-aanbieder.feature).
  /**
   * Een toekenning voorbereiden met "niet via het berichtenverkeer" (R-031); zonder reden is `reden` null. De stand
   * erna, of waarom niet.
   */
  abstract bereidToekenningVoorBuitenHetBerichtenverkeer(
    melding: string,
    motivering: string,
    reden: string | null,
  ): Promise<UitkomstBesluit>;
  /** De open taken `retourbericht` bij de melding in Mijn taken (R-032). */
  abstract retourtakenInMijnTaken(melding: string): Promise<readonly RetourtaakInMijnTaken[]>;
  /** De vernietigingslijst van de eigen teams (R-035); `geweigerd` zonder de rol teamleider. */
  abstract vernietigingslijst(): Promise<readonly ZaakOpDeVernietigingslijst[] | 'geweigerd'>;
  abstract geefAkkoordOpVernietigen(zaak: string): Promise<UitkomstOordeel>;
  /** Uitzonderen met een reden en een einddatum (JJJJ-MM-DD); zonder reden weigert het platform (R-035). */
  abstract zonderUitVanVernietigen(zaak: string, reden: string | null, einddatum: string): Promise<UitkomstOordeel>;
  /** Een andere einddatum voor een zaak die al is uitgezonderd, met een eigen reden (GC-268). */
  abstract kiesAndereEinddatum(zaak: string, uitzondering: UitzonderingVanDeZaak): Promise<UitkomstOordeel>;
  /** Zoals de zaak in het overzicht van uitgezonderde zaken staat, of null als ze er niet in staat. */
  abstract uitzonderingVan(zaak: string): Promise<UitzonderingVanDeZaak | null>;
  /** De toewijzing opnieuw versturen vanuit de taak `retourbericht` bij de melding (R-033). */
  abstract verstuurToewijzingOpnieuw(melding: string, taak: string): Promise<UitkomstOpnieuwVersturen>;
}

/** Wat de ontvangstbevestiging noemt (R-008); datums als JJJJ-MM-DD. */
export interface Ontvangstbevestiging {
  readonly melding: string;
  readonly meldingsdatum: string;
  readonly onderzoekUiterlijk: string;
  readonly planInElkGevalTotEnMet: string;
  readonly cliëntondersteuning: string;
}

export interface EigenZaak {
  readonly melding: string;
  readonly status: string;
  /** Null als de zaak klaar of gesloten is: dan noemt het scherm geen dag. */
  readonly onderzoekUiterlijk: string | null;
}

export type UitkomstMelden = Ontvangstbevestiging | 'geweigerd';

/**
 * Eén regel van "Wie zag mijn gegevens" (R-024, ADR-0036): per dag, rol, wat, doel en melding samengevat, zonder naam,
 * ID of tijd. De rol en wat in de woorden van de API (`RolInLijst`, `Wat` in raadplegingen/domain/raadpleging.ts); het doel als de
 * tekst die de inwoner leest. Datums als JJJJ-MM-DD; `meldingsdatum` null als de regel bij geen melding hoort.
 */
export interface RaadplegingVoorDeInwoner {
  readonly datum: string;
  readonly rol:
    | 'consulent'
    | 'teamleider'
    | 'toetser'
    | 'besluitvormer'
    | 'inkomensconsulent'
    | 'inkomensteamleider'
    | 'inkomensbesluitvormer'
    | 'uitkeringsadministrateur'
    | 'jeugdconsulent'
    | 'jeugdteamleider'
    | 'jeugdbesluitvormer'
    | 'automatisch'
    | 'beheer'
    | 'melder namens'
    | 'overig';
  readonly wat: 'bekeken' | 'vastgelegd' | 'verstrekt';
  readonly doel: string;
  readonly aantal: number;
  readonly meldingsdatum: string | null;
  /** Alleen bij `verstrekt`: de naam van de aanbieder die de gegevens kreeg (R-031 van wmo-aanvraag). */
  readonly aanbieder?: string;
  /** Alleen bij bijzondere bijstand: de dag van ontvangst van de aanvraag (R-072 van inkomen). */
  readonly bijstandsaanvraagdatum?: string;
  /** Alleen bij jeugdhulp: de dag van ontvangst van de aanvraag en de voornaam van het kind (R-037 van jeugd). */
  readonly jeugdaanvraagdatum?: string;
  readonly voornaam?: string;
}

/** Wat de inwoner bij "Wie zag mijn gegevens" krijgt: de regels, en alle tekst zoals hij die krijgt (het antwoord of het scherm). */
export interface Raadplegingen {
  readonly regels: readonly RaadplegingVoorDeInwoner[];
  readonly tekst: string;
}

/** Een geopend bericht zoals de inwoner het leest (R-021): de uiterste datum uit de bevestiging, en alle tekst. */
export interface GeopendBericht {
  readonly bericht: string;
  readonly onderzoekUiterlijk: string;
  readonly tekst: string;
}

/** De keuze voor de kennisgeving per e-mail (R-021), met het eigen adres van de inwoner in dit scenario of geen adres. */
export interface KeuzeVoorDeKennisgeving {
  readonly opEigenAdres: boolean;
  readonly wilKennisgeving: boolean;
}

export type UitkomstKennisgeving = 'ingesteld' | 'geweigerd';

/** Wat een inwoner in het portaal doet (ADR-0026), via de API of via het portaal in de browser. */
export abstract class GebruikHetPortaal extends Ability {
  /** Melden voor zichzelf, met of zonder instemming met berichten via het portaal (Awb art. 2:8). */
  abstract meld(instemmingPortaal: boolean): Promise<UitkomstMelden>;
  /** Melden namens een ander, die de gemeente kent bij zijn BSN (R-007); de melder is niet de cliënt. */
  abstract meldNamens(cliënt: string, instemmingPortaal: boolean): Promise<UitkomstMelden>;
  /** Wie zag mijn gegevens (R-024): de raadplegingen van de eigen gegevens. */
  abstract raadplegingen(): Promise<Raadplegingen>;
  abstract eigenZaken(): Promise<readonly EigenZaak[]>;
  abstract bekijkEigenMelding(melding: string): Promise<UitkomstInzien>;
  /** Of de ontvangstbevestiging van deze melding bij de berichten staat (R-021). */
  abstract staatBevestigingBijDeBerichten(melding: string): Promise<boolean>;
  /** De laatste verstrekte versie, of geweigerd: niet de cliënt, of er is niets verstrekt (R-014). */
  abstract leesVerslag(melding: string): Promise<VerslagVoorDeInwoner | 'geweigerd'>;
  /** Vraagt om een correctie; geeft het ID van het verzoek (R-017). */
  abstract vraagCorrectie(melding: string, tekst: string): Promise<string>;
  abstract correctie(melding: string, correctie: string): Promise<Correctie>;
  /** Reageert op de laatste verstrekte versie van het verslag (R-015); geweigerd: niet de cliënt, niets verstrekt of geen antwoord over het verslag. */
  abstract reageer(melding: string, antwoorden: Reactieantwoorden): Promise<UitkomstReageren>;
  /** De eigen zaak: verwijst ze naar het verslag, en kan de inwoner een aanvraag doen (R-014, R-016)? */
  abstract eigenZaak(melding: string): Promise<ZaakVoorDeInwoner>;
  /** Opent de ontvangstbevestiging van de eigen melding bij de berichten (R-021). */
  abstract openOntvangstbevestiging(melding: string): Promise<GeopendBericht>;
  /** Een bericht openen bij zijn ID; geweigerd als het niet van de inwoner is (R-021). */
  abstract probeerBerichtTeOpenen(bericht: string): Promise<UitkomstInzien>;
  /** De keuze voor de e-mail opslaan (R-021, Awb 2:10 lid 1); geweigerd: een e-mail willen zonder adres. */
  abstract stelKennisgevingIn(keuze: KeuzeVoorDeKennisgeving): Promise<UitkomstKennisgeving>;
  /** De keuze zoals het portaal hem laat zien. */
  abstract kennisgeving(): Promise<KeuzeVoorDeKennisgeving>;
  /** De ID's van de documenten die met de inwoner zijn gedeeld, bij de eigen melding (R-018). */
  abstract gedeeldeDocumenten(melding: string): Promise<readonly string[]>;
  /** De inhoud van een document, of geweigerd: niet gedeeld, of niet de cliënt (R-018). */
  abstract haalDocumentOp(melding: string, document: string): Promise<Uint8Array | 'geweigerd'>;
  /** Een persoonlijk plan bij de eigen melding (R-020); nooit geweigerd om de datum (R-VB3). */
  abstract dienPersoonlijkPlanIn(melding: string, bestand: Bestand): Promise<void>;
  /** Hoeveel persoonlijke plannen bij de eigen melding als ontvangen staan (R-020). */
  abstract ontvangenPersoonlijkePlannen(melding: string): Promise<number>;
  // De aanvraag en de beschikking (R-025, R-030).
  abstract vraagAan(melding: string, voorziening: string): Promise<UitkomstAanvragen>;
  abstract eigenAanvraag(melding: string): Promise<EigenAanvraag | null>;
  /** Bij de eigen aanvraag later alsnog kiezen voor berichten in het portaal (R-025). */
  abstract stemAlsnogIn(melding: string): Promise<void>;
  abstract bevestigingVanDeAanvraag(melding: string): Promise<BevestigingVanDeAanvraag | null>;
  abstract beschikkingBij(melding: string): Promise<BeschikkingVoorDeInwoner | null>;
  /** Het bericht met de vraag om een reactie; null als dat er niet is (R-089). */
  abstract reactievraagBij(melding: string): Promise<ReactievraagVoorDeInwoner | null>;
  /** Het bericht dat de zaak is doorgestuurd; null als dat er niet is (R-091). */
  abstract doorsturingBij(melding: string): Promise<Doorsturing | null>;
  /** Het bericht dat de zaak is gesloten; null als dat er niet is (R-092). */
  abstract sluitingBij(melding: string): Promise<SluitingVoorDeInwoner | null>;
  /** Het bericht met de vraag om een aanvulling; null als dat er niet is (R-090). */
  abstract aanvulvraagBij(melding: string): Promise<AanvulvraagVoorDeInwoner | null>;
  /** De dag van intrekken (JJJJ-MM-DD) in het bericht `aanvraag ingetrokken`; null als dat bericht er niet is (R-048). */
  abstract ingetrokkenVolgensHetBericht(melding: string): Promise<string | null>;
  /** Wat "mijn zaak" zegt over hoe lang de gemeente bewaart (R-034); null zolang de zaak geen categorie heeft. */
  abstract bewaartermijnBij(melding: string): Promise<BewaartermijnVoorDeInwoner | null>;
}

/** Wie een handeling in de audittrail deed, gezien vanuit de melding. */
export type Door = 'de cliënt' | 'het systeem' | 'een ander';

export interface AuditregelOverMelding {
  readonly handeling: string;
  readonly doel: string;
  readonly door: Door;
  readonly tijdstip: Date;
}

/** Een auditregel die er na een merkteken bij kwam (zie `merkAudittrail`). */
export interface NieuweAuditregel {
  readonly handeling: string;
  readonly doel: string;
  readonly tijdstip: Date;
  /** Of de regel het BSN noemt dat de gemeente niet kent; dat hoort nooit (CM5). */
  readonly noemtHetOnbekendeBsn: boolean;
}

export type Verdeling = 'caseload' | 'geen';
/** Hoe een team verdeelt, in de woorden van de werkplek (R-076). Alleen de eerste twee kan een beheerder kiezen. */
export type Verdeelwoord = 'op aantal zaken' | 'niet automatisch';

/**
 * Een regel uit de geschiedenis van een team, een lidmaatschap of een medewerker (migratie 0026). `door` is een naam uit
 * de specificatie, "het beheer" (de beheerrol, zoals de testgegevens) of "een ander". Bij een lidmaatschap `wie` en
 * `rol`; bij een team of een medewerker de naam erna.
 */
export interface Geschiedenisregel {
  readonly wat: 'team' | 'lidmaatschap' | 'medewerker';
  readonly soort: 'beginstand' | 'toevoegen' | 'wijzigen' | 'verwijderen';
  readonly door: string;
  readonly wie: string | null;
  readonly rol: string | null;
  readonly naam: string | null;
}

export interface Auditregel {
  readonly melding: string;
  readonly handeling: string;
  readonly doel: string;
  readonly tijdstip: Date;
}

/** Testgegevens klaarzetten en de audittrail uitlezen, buiten de gebruikersinterface om. */
/** Van een mogelijke dubbele persoon alleen of een gegeven gelijk is (R-006, AUD-076). */
export type Overeenkomst = 'gelijk' | 'verschilt' | 'onbekend';
export interface VergelekenPersonen {
  readonly voornamen: Overeenkomst;
  readonly postcode: Overeenkomst;
  readonly huisnummer: Overeenkomst;
}
export type RedenGeenDubbele = 'identiteit vastgesteld' | 'gegevens verschillen';

export abstract class BeheerTestgegevens extends Ability {
  abstract gemeentenBestaan(gemeenten: readonly string[]): Promise<void>;
  abstract consulentWerktVoor(consulent: string, gemeente: string): Promise<void>;
  /** Haalt weg dat de inwoner in een eerdere run instemde met berichten via het portaal: intrekken kan niet (LES-0011). */
  abstract heeftNooitIngestemd(inwoner: string): Promise<void>;
  abstract gemeenteVan(consulent: string): string;
  /** Een melding bij het standaardteam, toegewezen aan de consulent. */
  abstract wijsMeldingToe(gemeente: string, melding: string, meldingsdatum: string, consulent: string): Promise<void>;
  abstract auditregels(gemeente: string, consulent: string): Promise<readonly Auditregel[]>;
  /** Geeft een medewerker voor de duur van het scenario ook de rol consulent in het token. */
  abstract werktOokAlsConsulent(medewerker: string): Promise<void>;
  abstract teamBestaat(team: string, gemeente: string): Promise<void>;
  abstract wordtLid(medewerker: string, team: string, rol: Teamrol): Promise<void>;
  abstract verlaatTeam(medewerker: string, team: string): Promise<void>;
  /** De gemeente laat een voorziening voor de duur van het scenario door een andere aanbieder leveren (R-031). */
  abstract kiestAndereAanbieder(gemeente: string, voorziening: string): Promise<void>;
  /** Een melding bij een team, toegewezen aan een consulent of aan niemand (null), zo nodig al afgerond. */
  abstract legMeldingBijTeam(
    melding: string,
    meldingsdatum: string,
    team: string,
    consulent: string | null,
    afgerond?: boolean,
  ): Promise<void>;
  /** Per getal een zaak van het team waarvan het onderzoek zo veel dagen duurde; de rest ging op één dag, en het besluit werd die dag bekend (R-086). */
  abstract legKlareZakenBijTeam(team: string, bekendOp: string, onderzoeksdagen: readonly number[]): Promise<void>;
  /**
   * Een melding van een inwoner, met de inwoner als cliënt (bij zijn BSN), toegewezen aan een consulent; met een
   * synthetische hulpvraag en zo nodig afgerond (zaak-voorbereiden.feature). Als testgegeven, zonder auditregel.
   */
  abstract meldingVanInwoner(
    melding: string,
    inwoner: string,
    consulent: string,
    opties: { readonly hulpvraag: boolean; readonly afgerond: boolean },
  ): Promise<void>;
  /**
   * De cliënt van de melding heeft geen BSN, en de gemeente kende al iemand met dezelfde achternaam, geboortedatum en voornamen op een ander
   * adres: met de open taak die het koppelen dan maakt (R-006). Als testgegeven, want een melding zonder BSN kan nog niet via de API.
   */
  abstract cliëntLijktOpEenBekende(melding: string): Promise<void>;
  /** Versie 1 van het verslag, verstrekt op die dag om 10:00 Nederlandse tijd (R-013), als testgegeven (ADR-0015). */
  abstract verslagVerstrektOp(melding: string, dag: string): Promise<void>;
  /** Wat een melding herkenbaar maakt in een andere zaak: haar ID van de API en haar hulpvraag. */
  abstract kenmerkenVan(melding: string): Promise<readonly string[]>;
  /** De status zoals die in de database van de gemeente staat, buiten de gebruiker om. */
  abstract statusVan(gemeente: string, melding: string): Promise<string>;
  // Berichten en de kennisgeving (R-021, ADR-0031; berichten-en-kennisgeving.feature).
  /** De naam en de geboortedatum van de cliënt van een melding zoals de gemeente ze kent (R-052). */
  abstract cliëntVan(melding: string): Promise<CliëntVanDeZaak>;

  /** De hulpvraag van een melding zoals de gemeente hem kent, of null. */
  abstract hulpvraagBij(gemeente: string, melding: string): Promise<string | null>;
  /** Het ID van de ontvangstbevestiging bij een melding, in de database van de gemeente. */
  abstract ontvangstbevestigingBij(gemeente: string, melding: string): Promise<string>;
  /**
   * Wat de kennisgever op het bericht schreef (`kennisgeving sturen` of `kennisgeving niet sturen`, doel), zodra er iets
   * staat; wacht daar hoogstens `wachtMs` op (LES-0016).
   */
  abstract kennisgeverOverHetBericht(
    gemeente: string,
    bericht: string,
    wachtMs: number,
  ): Promise<readonly { readonly handeling: string; readonly doel: string }[]>;
  /** De auditregels over de keuze van de inwoner voor de kennisgeving, na het merkteken. */
  abstract auditOverDeKennisgevingSinds(
    gemeente: string,
    merkteken: string,
    inwoner: string,
  ): Promise<readonly { readonly handeling: string; readonly doel: string; readonly tijdstip: Date }[]>;
  /** Of een auditregel na het merkteken het eigen adres van de inwoner noemt; dat hoort nooit (R-021). */
  abstract auditNoemtHetAdresSinds(gemeente: string, merkteken: string, inwoner: string): Promise<boolean>;
  /** De mails in Mailpit aan het eigen adres van de inwoner in dit scenario: onderwerp en tekst (ADR-0031). */
  abstract mailsAanHetEigenAdres(
    inwoner: string,
  ): Promise<readonly { readonly onderwerp: string; readonly tekst: string }[]>;
  /** Elke auditregel over een melding in de audittrail van een gemeente, ongeacht wie hem schreef. */
  abstract auditOverMelding(gemeente: string, melding: string): Promise<readonly AuditregelOverMelding[]>;
  /** Elke auditregel over een melding uit de specificatie, bij haar naam in het scenario, ongeacht wie hem schreef. */
  abstract auditOverDeMelding(gemeente: string, melding: string): Promise<readonly AuditregelOverMelding[]>;
  /** Elke auditregel over een document bij een melding; wie, gezien vanuit die melding (R-018). */
  abstract auditOverDocument(
    gemeente: string,
    melding: string,
    document: string,
  ): Promise<readonly AuditregelOverMelding[]>;
  /** Elke auditregel over het verslag bij een melding, ook als er alleen een concept is (R-015). */
  abstract auditOverHetVerslag(gemeente: string, melding: string): Promise<readonly AuditregelOverMelding[]>;
  abstract isToegewezen(gemeente: string, melding: string): Promise<boolean>;
  /** Of de melding aan deze consulent is toegewezen, in de database van diens gemeente. */
  abstract isToegewezenAan(melding: string, consulent: string): Promise<boolean>;
  /** Of de melding bij dit team ligt en aan niemand is toegewezen, in de database van de gemeente van het team. */
  abstract ligtZonderConsulentBij(melding: string, team: string): Promise<boolean>;
  /** Wijst een melding die een inwoner in het portaal deed, toe aan een consulent van dezelfde gemeente. */
  abstract wijsGemeldeMeldingToe(melding: string, consulent: string): Promise<void>;
  /**
   * Meldingen uit het portaal (het standaardteam, ADR-0020) krijgen voor de duur van het scenario een verdeelregel
   * met een versie boven de hoogste die er al is (ADR-0027).
   */
  abstract verdeelPortaalmeldingen(gemeente: string, soort: Verdeling): Promise<void>;
  /** Vijf synthetische medewerkers met de rol consulent, voor de duur van het scenario: anders telt er niets (R-087). */
  abstract zijnGenoegConsulenten(gemeente: string): Promise<void>;
  /** Voor de duur van het scenario telt de gemeente, met zoveel afgebroken contactmomenten; null: ze telt niet, en er is niets geteld (R-087). */
  abstract zetGebruik(gemeente: string, contactmomenten: number | null): Promise<void>;
  /** De wijk waar de inwoner woont, hoort voor de duur van het scenario bij dit team, of bij geen (R-081 en R-082). */
  abstract legWijkBijTeam(inwoner: string, team: string | null): Promise<void>;
  /**
   * De openstaande meldingen van twee consulenten in het portaalteam gelijk (`evenveel`) of de eerste één minder
   * (`minder`), met hulpmeldingen voor de duur van het scenario (C-R02). Het team heeft dan precies deze twee
   * consulenten; is er een andere, dan faalt het: die zou de uitkomst onbepaald maken.
   */
  abstract openstaandInHetPortaalteam(eerste: string, tweede: string, stand: 'evenveel' | 'minder'): Promise<void>;
  /** Een toewijzing aan de eerste met het tijdstip van nu, later dan elke toewijzing aan de tweede (C-R02). */
  abstract laatsteToewijzingLaterDan(eerste: string, tweede: string): Promise<void>;
  /** Met het account van deze medewerker is nog nooit ingelogd (R-009, AUD-018), voor de duur van het scenario. */
  abstract logdeNooitIn(medewerker: string): Promise<void>;
  /** Afwezig op de dag van vandaag in Nederland (R-009), voor de duur van het scenario. */
  abstract isVandaagAfwezig(medewerker: string): Promise<void>;
  /** Wat een teamleider hierna voor deze medewerker vastlegt, gaat na het scenario weg. */
  abstract ruimAfwezigheidOp(medewerker: string): Promise<void>;
  /**
   * Elke consulent in het portaalteam is vandaag afwezig, voor de duur van het scenario: in de gemeente van de
   * verdeelregel die het scenario het laatst zette (`verdeelPortaalmeldingen`).
   */
  abstract alleConsulentenVanHetPortaalteamAfwezig(): Promise<void>;
  /** Voor de duur van het scenario lid van het team dat de meldingen uit het portaal krijgt. */
  abstract wordtLidVanHetPortaalteam(medewerker: string, rol: Teamrol): Promise<void>;
  /**
   * De consulent is lid van het portaalteam en heeft daar de minste openstaande meldingen (C-R02): een
   * synthetische collega krijgt er één meer, wat eerdere runs ook achterlieten.
   */
  abstract heeftDeMinsteInHetPortaalteam(consulent: string): Promise<void>;
  /**
   * Of het contactmoment in de database van de gemeente aan deze inwoner hangt; met `null`: of het aan niemand hangt
   * (R-019).
   */
  abstract hangtContactmomentAan(gemeente: string, contactmoment: string, inwoner: string | null): Promise<boolean>;
  /** De meldingen die bij het contactmoment zijn geregistreerd; hoogstens één (GC-034). */
  abstract meldingenBijContactmoment(gemeente: string, contactmoment: string): Promise<readonly string[]>;
  /** Of de inwoner de cliënt van de melding is (R-006). */
  abstract isCliëntVan(gemeente: string, melding: string, inwoner: string): Promise<boolean>;
  /** De meldingsdatum (JJJJ-MM-DD) zoals die in de database van de gemeente staat. */
  abstract meldingsdatumVan(gemeente: string, melding: string): Promise<string>;
  /** Of de gemeente een persoon kent met het BSN dat de drivers voor "een onbekende" gebruiken (R-019). */
  abstract kentDeOnbekende(gemeente: string): Promise<boolean>;
  /** Een merkteken in de audittrail van de gemeente: wat er daarna bij komt, vindt `auditregelsSinds`. */
  abstract merkAudittrail(gemeente: string): Promise<string>;
  /**
   * De auditregels van een medewerker die er na het merkteken bij kwamen. Voor een poging zonder ID in het antwoord,
   * zoals een geweigerd contactmoment: alleen wat deze poging toevoegde, niet wat er al stond (LES-0011).
   */
  abstract auditregelsSinds(
    gemeente: string,
    merkteken: string,
    medewerker: string,
  ): Promise<readonly NieuweAuditregel[]>;
  /** Elke auditregel over een contactmoment, ongeacht wie hem schreef. */
  abstract auditOverContactmoment(gemeente: string, contactmoment: string): Promise<readonly AuditregelOverMelding[]>;
  // Beheer van teams en medewerkers (R-023, ADR-0035), buiten de gebruiker om.
  /** De medewerker staat in de gemeente met zijn synthetische naam, zoals in de demo (ADR-0034). */
  abstract isBekendAlsMedewerker(medewerker: string): Promise<void>;
  /** Heeft de medewerker deze rol in het team, volgens de database van de gemeente van het team? */
  abstract isLid(medewerker: string, team: string, rol: Teamrol): Promise<boolean>;
  /** De gemeente waar een team van dit scenario bij hoort. */
  abstract gemeenteVanTeam(team: string): string;
  /**
   * Het team in de gemeente (null: zijn eigen gemeente): zijn naam (uit de specificatie als het die van het scenario is)
   * en het aantal leden; null als het team daar niet bestaat.
   */
  abstract teamIn(
    gemeente: string | null,
    team: string,
  ): Promise<{ readonly naam: string; readonly leden: number } | null>;
  /** De geschiedenis van een team en zijn lidmaatschappen, op volgorde (BH5, BH6). */
  abstract geschiedenisVanTeam(team: string): Promise<readonly Geschiedenisregel[]>;
  /** De geschiedenis van een medewerker bij het ID dat de driver hem gaf, op volgorde. */
  abstract geschiedenisVanMedewerker(medewerker: string): Promise<readonly Geschiedenisregel[]>;
  /** De weergavenaam van een medewerker bij het ID dat de driver hem gaf. */
  abstract naamVanMedewerker(medewerker: string): Promise<string | null>;
  /**
   * De auditregels van een medewerker in een gemeente over een team (zijn lidmaatschappen met `lid`) of over een
   * medewerker bij zijn ID (R-005, BE-I2).
   */
  abstract auditOverBeheer(
    gemeente: string,
    medewerker: string,
    over: { readonly team: string } | { readonly lid: string } | { readonly medewerker: string },
  ): Promise<readonly { readonly handeling: string; readonly doel: string; readonly tijdstip: Date }[]>;
  /**
   * De auditregels die de inwoner na het merkteken schreef over zijn eigen raadplegingen (R-024, WZ5 A): handeling en
   * doel. Op de persoon die de gemeente bij zijn BSN kent. Elk domein schrijft een eigen regel (ADR-0050), Jeugd een per kind (ADR-0043).
   */
  abstract raadplegingenAuditSinds(
    gemeente: string,
    merkteken: string,
    inwoner: string,
    domein: 'wmo' | 'inkomen' | 'jeugd',
  ): Promise<readonly { readonly handeling: string; readonly doel: string }[]>;
  /** Herstelt wat een scenario heeft veranderd: een extra rol, en een verdeelregel of lidmaatschap van het portaalteam. */
  // Aanvragen en beschikken (R-016, R-021, R-030; aanvragen-en-beschikken.feature).
  /**
   * Zet de meldingsdatum van een melding uit het portaal zeven weken terug, zodat de onderzoekstermijn is verstreken en
   * aanvragen kan zonder verslag (R-016). Als testgegeven, zonder auditregel (ADR-0015).
   */
  abstract laatOnderzoekstermijnVerstrijken(melding: string): Promise<void>;
  /** Zet de vraag om een aanvulling zo ver terug dat de laatste dag gisteren was (R-090). Als testgegeven, zonder auditregel. */
  abstract laatAanvultermijnVerstrijken(melding: string): Promise<void>;
  /** Het ID van het bericht van deze soort bij de melding, of null. */
  abstract berichtBij(gemeente: string, melding: string, soort: string): Promise<string | null>;
  /** Welke toets er gold toen de beschikking werd vastgesteld (`altijd` of `nooit`), of null zonder beschikking. */
  abstract toetsBijDeBeschikking(gemeente: string, aanvraag: string): Promise<string | null>;
  /** De versie van het verslag die de vastgestelde beschikking noemt; null zonder verslag. */
  abstract verslagversieInDeBeschikking(gemeente: string, aanvraag: string): Promise<number | null>;
  // De toewijzing naar de aanbieder (R-031 tot en met R-033; toewijzing-naar-aanbieder.feature).
  /** Zegt de nagebootste keten wat ze met de berichten van deze aanvraag doet; als testgegeven, als beheerrol. */
  abstract stuurDeNagebootsteKeten(gemeente: string, aanvraag: string, gedrag: Ketengedrag): Promise<void>;
  /** De toewijzing bij de beschikking van deze aanvraag met haar berichten, of null. */
  abstract toewijzingBij(gemeente: string, aanvraag: string): Promise<ToewijzingInDeWachtrij | null>;
  /**
   * Wacht tot de verzender bij het laatste bericht van de toewijzing zover is, hoogstens `wachtMs` (LES-0016). Geeft
   * terug of het moment kwam.
   */
  abstract wachtOpDeVerzender(
    gemeente: string,
    aanvraag: string,
    tot: Verzendmoment,
    wachtMs: number,
  ): Promise<boolean>;
  /**
   * Zet de verzending van het laatste bericht zoveel dagen terug, zodat de retourtermijn is verstreken (R-032). Als
   * testgegeven, zonder auditregel (ADR-0015).
   */
  abstract zetDeVerzendingTerug(gemeente: string, aanvraag: string, dagen: number): Promise<void>;
  /** De auditregels over de toewijzing van deze aanvraag en over haar berichten, de oudste eerst. */
  abstract auditOverDeToewijzing(gemeente: string, aanvraag: string): Promise<readonly AuditregelOverDeToewijzing[]>;
  /** De taak `retourbericht` bij de melding die het laatst ontstond: haar ID en of ze open is, of null. */
  abstract retourtaakBij(
    gemeente: string,
    melding: string,
  ): Promise<{ readonly id: string; readonly status: 'open' | 'afgehandeld' } | null>;
  /** Het BSN van een inwoner uit de achtergrond, om te toetsen wat er in een bericht staat; nooit in een melding of log. */
  /**
   * Een afgeronde zaak met een toekenning die zoveel jaar geleden is bekendgemaakt, bij een team en een consulent, met
   * auditregels van toen (R-034: de laatste wijziging komt uit de audit). De cliënt is een synthetische persoon zonder
   * BSN; met `zelfdePersoonAls` de persoon van een eerdere zaak van dit scenario.
   */
  abstract afgerondeZaakUitHetVerleden(
    zaak: string,
    consulent: string,
    team: string,
    jarenGeleden: number,
    zelfdePersoonAls: string | null,
  ): Promise<ZaakUitHetVerleden>;
  /** Start het beheercommando dat vernietigt voor één gemeente, met `--voer-uit`, alleen voor deze zaken (LES-0011). */
  abstract vernietig(gemeente: string, zaken: readonly string[]): Promise<Vernietigingsrun>;
  /** Wat er van een zaak nog in de database van de gemeente staat. */
  abstract restVanDeZaak(
    gemeente: string,
    zaak: string,
  ): Promise<{
    readonly melding: boolean;
    readonly aanvraag: boolean;
    readonly beschikking: boolean;
    readonly persoon: boolean;
  }>;
  abstract verklaringVanVernietiging(gemeente: string, zaak: string): Promise<Verklaring | null>;
  abstract auditOverDeZaak(gemeente: string, zaak: string): Promise<readonly AuditregelOverDeZaak[]>;
  /** Het ID van een medewerker zoals de audit en de verklaring het noemen. */
  abstract idVanMedewerker(medewerker: string): Promise<string>;
  abstract bsnVan(inwoner: string): string;
  abstract ruimOp(): Promise<void>;
}
