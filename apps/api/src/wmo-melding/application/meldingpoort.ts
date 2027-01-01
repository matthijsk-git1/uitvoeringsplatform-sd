import type { Doorsturing } from '../../zaakeinde/domain/doorsturen.js';
import type { Sluiting } from '../../zaakeinde/domain/sluiten.js';
import type { AanleidingRetourtaak } from '../domain/taak.js';
import type { Onderwerp } from '../domain/verslag.js';
import type { EindeZonderBesluit, MeldingGegevens } from './poorten.js';

// Wat de context wmo-melding aanbiedt aan de context wmo-aanvraag (ADR-0037, optie 1A): de melding lezen en
// vergrendelen, de cliënt, de instemming met het portaal, en een bericht voor de cliënt. De aanvraag schrijft nooit
// zelf in de tabellen van de melding: dat loopt via deze poort, binnen de transactie van de aanroeper, en voor de verzender
// via `retourtaak-opslag.ts`. Wat de aanvraag verder van deze module gebruikt, staat in `wmo-aanvraag/grenzen.test.ts`.
// Bij het bekendmaken van de beschikking gaat de melding naar `afgerond` (`rondAf`; R-004, R-030).

/**
 * Een bericht voor de cliënt dat de aanvraag laat ontstaan (R-021, R-025): de inhoud is een momentopname die de
 * context wmo-aanvraag maakt. `beslissingTot` is het einde van de beslistermijn uit die momentopname, voor de
 * kennisgeving (migratie 0030).
 */
export interface NieuwAanvraagbericht {
  readonly id: string;
  readonly persoon: string;
  readonly melding: string;
  readonly soort: 'ontvangstbevestiging aanvraag';
  readonly inhoud: unknown;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
  /** JJJJ-MM-DD */
  readonly beslissingTot: string;
}

/**
 * De beschikking als bericht voor de cliënt (R-030): de volledige tekst als momentopname. `bezwaarTot` is de laatste
 * dag van de bezwaartermijn uit die momentopname, voor de kennisgeving (migratie 0031).
 */
export interface NieuwBeschikkingbericht {
  readonly id: string;
  readonly persoon: string;
  readonly melding: string;
  readonly soort: 'beschikking';
  readonly inhoud: unknown;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
  /** JJJJ-MM-DD */
  readonly bezwaarTot: string;
}

/** De bevestiging dat de cliënt de aanvraag introk (R-048 van wmo-aanvraag), als momentopname (migratie 0061). */
export interface NieuwIntrekkingsbericht {
  readonly id: string;
  readonly persoon: string;
  readonly melding: string;
  readonly soort: 'aanvraag ingetrokken';
  readonly inhoud: unknown;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
}

/**
 * De vraag om te reageren voordat de gemeente afwijst (R-089 van wmo-aanvraag; migratie 0130), of om de aanvraag aan te vullen (R-090; migratie 0133), als
 * momentopname.
 */
export interface NieuwVraagbericht {
  readonly id: string;
  readonly persoon: string;
  readonly melding: string;
  readonly soort: 'reactie gevraagd' | 'aanvulling gevraagd';
  readonly inhoud: unknown;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
  /** JJJJ-MM-DD: de laatste dag om te reageren of aan te vullen, voor de kennisgeving. */
  readonly reactieTot: string;
}

/** Dat de gemeente de zaak doorstuurde (R-091) of sloot (R-092), als momentopname (migratie 0135). */
export interface NieuwEindebericht {
  readonly id: string;
  readonly persoon: string;
  readonly melding: string;
  readonly soort: Eindeberichtsoort;
  readonly inhoud: unknown;
  /** ISO-tijdstip; gelijk aan dat van de handeling. */
  readonly toegankelijkOp: string;
}
export type Eindeberichtsoort = 'doorgestuurd' | 'zaak gesloten';

export type NieuwBerichtVanDeAanvraag =
  NieuwAanvraagbericht | NieuwBeschikkingbericht | NieuwIntrekkingsbericht | NieuwVraagbericht | NieuwEindebericht;

interface Vastlegging {
  /** Intern ID van wie het deed. */
  readonly door: string;
  /** ISO-tijdstip. */
  readonly op: string;
}

export interface VastgelegdeDoorsturing extends Doorsturing, Vastlegging {}

/** Eén keer sluiten of heropenen (R-092); de laatste telt. */
export type Sluithandeling = Vastlegging & { readonly volgnummer: number } & (
    | { readonly handeling: 'gesloten'; readonly sluiting: Sluiting }
    /** `bijAanvraag`: de zaak ging open doordat er alsnog een aanvraag kwam. */
    | { readonly handeling: 'heropend'; readonly bijAanvraag: boolean }
  );

/** Doorsturen, sluiten en heropenen (R-091, R-092). Wie schrijft, houdt de lock op de melding vast. */
export interface Zaakeindepoort {
  /** Doorgestuurd of nu gesloten, of null. */
  eindeVan(melding: string): Promise<EindeZonderBesluit | null>;
  doorsturing(melding: string): Promise<VastgelegdeDoorsturing | undefined>;
  /** Eén doorsturing per melding (primaire sleutel). */
  voegDoorsturingToe(melding: string, doorsturing: VastgelegdeDoorsturing): Promise<void>;
  /** Elke keer sluiten en heropenen, de oudste eerst. */
  sluithandelingen(melding: string): Promise<readonly Sluithandeling[]>;
  voegSluithandelingToe(melding: string, handeling: Sluithandeling): Promise<void>;
  /**
   * Is er een andere zaak van deze cliënt met dit zaaknummer die nog loopt? Neemt er een lock op, zodat ze niet intussen dichtgaat; houdt
   * een ander haar vast, dan is ze bezet (ADR-0033).
   */
  zaakLooptDoor(zaaknummer: string, cliënt: string, nietDeze: string): Promise<boolean>;
  /** Staat de bevestiging van deze handeling bij de berichten van de cliënt? Anders gaat ze per post. */
  heeftEindebericht(melding: string, soort: Eindeberichtsoort, op: string): Promise<boolean>;
  /** De weergavenaam, of null als de gemeente haar niet (meer) kent. */
  naamVanMedewerker(medewerker: string): Promise<string | null>;
}

/** Een verstrekte versie van het verslag zoals de cliënt haar kreeg (R-014). */
export interface VerstrektVerslag {
  readonly verslag: string;
  readonly versie: number;
  /** ISO-tijdstip. */
  readonly verstrektOp: string;
  readonly onderwerpen: readonly Onderwerp[];
}

/** Een taak `retourbericht`: over welk uitgaand bericht ze gaat en of ze al is afgehandeld. */
export interface Retourtaakverwijzing {
  readonly id: string;
  readonly uitgaandBericht: string;
  /** Waarom de taak ontstond; null als de database een aanleiding geeft die de code niet kent. */
  readonly aanleiding: AanleidingRetourtaak | null;
  readonly afgehandeld: boolean;
}

export interface Meldingpoort extends Zaakeindepoort {
  /**
   * De eerste stap van elke schrijvende transactie op een melding (ADR-0033): een rij-lock tot het einde van de
   * transactie. Geeft de melding met het tijdstip van de eerste verstrekking van het verslag (R-013), of undefined
   * als de melding er niet is.
   */
  vergrendelMelding(
    id: string,
  ): Promise<(MeldingGegevens & { readonly eersteVerstrekking: string | null }) | undefined>;
  /** Het zaaknummer per melding (R-051), in één query; een melding die er niet is, ontbreekt. */
  zaaknummers(meldingen: readonly string[]): Promise<ReadonlyMap<string, string>>;
  /** De persoon met de rol cliënt bij de melding. */
  cliëntVan(melding: string): Promise<string | undefined>;
  /** Heeft de persoon ingestemd met berichten via het portaal (B-007 art. 2:8)? */
  heeftInstemming(persoon: string): Promise<boolean>;
  /**
   * Legt vast dat de persoon bij het aanvragen instemde met berichten via het portaal (R-025; B-007 art. 2:8). Er
   * wordt alleen toegevoegd. Hoort bij de handeling aanvragen: de aanroeper schrijft die auditregel.
   */
  voegInstemmingBijAanvragenToe(persoon: string, tijdstip: string): Promise<void>;
  /** Legt vast dat de persoon na het aanvragen alsnog instemde, voor alle berichten van de Wmo (R-025). */
  voegLatereInstemmingToe(persoon: string, tijdstip: string): Promise<void>;
  voegAanvraagberichtToe(bericht: NieuwBerichtVanDeAanvraag): Promise<void>;
  /** Staat de bevestiging van een intrekking bij de berichten van de cliënt? Anders gaat ze per post. */
  heeftIntrekkingsbericht(melding: string): Promise<boolean>;
  /**
   * De melding naar `afgerond` (R-004): bij het bekendmaken van de beschikking (R-030) of een intrekking (R-048). De aanroeper houdt de lock op
   * de melding vast en schrijft de auditregel van de handeling in dezelfde transactie. Een melding die al `afgerond`
   * is, blijft dat.
   */
  rondAf(melding: string): Promise<void>;
  /**
   * De laatst verstrekte versie van het verslag bij de melding, met de onderwerpen, of undefined als er geen is. Voor
   * de conceptbeschikking, de toetser en de besluitvormer (R-028, R-029).
   */
  laatsteVerstrekteVersie(melding: string): Promise<VerstrektVerslag | undefined>;
  /**
   * Het nummer van de laatst verstrekte versie van het verslag per melding, zonder inhoud, voor de lijst Besluiten
   * (R-029). Een melding zonder verstrekt verslag staat er niet in.
   */
  laatsteVerslagversies(meldingen: readonly string[]): Promise<ReadonlyMap<string, number>>;
  /**
   * Hoeveel correctieverzoeken van de cliënt bij het verslag van deze melding nog niet zijn afgehandeld (R-017), over
   * alle versies. Alleen het aantal, zonder de tekst: voor de toetser en de besluitvormer (R-029, R-030).
   */
  aantalOpenCorrectieverzoeken(melding: string): Promise<number>;
  /**
   * Wie aan het verslag van deze melding schreef: interne ID's van wie een versie verstrekte of het concept het laatst opsloeg. Alleen om te
   * toetsen wie mag vaststellen (R-030). Wie eerder in het concept schreef, en daarna niet meer, bewaart het verslag niet.
   */
  verslagauteurs(melding: string): Promise<readonly string[]>;
  /**
   * De taak `retourbericht` met dit ID bij deze melding (R-032 van wmo-aanvraag), of undefined als ze er niet is of
   * van een andere soort is.
   */
  retourtaak(melding: string, taak: string): Promise<Retourtaakverwijzing | undefined>;
  /**
   * Voegt de afhandeling van een taak toe (ADR-0029: alleen toevoegen). De aanroeper houdt de lock op de melding.
   * `reden` alleen bij een taak `retourbericht` die wordt afgehandeld zonder opnieuw te versturen (R-033).
   */
  handelTaakAf(melding: string, taak: string, door: string, tijdstip: string, reden?: string): Promise<void>;
}
