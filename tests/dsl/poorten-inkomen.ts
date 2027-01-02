import { Ability } from '@serenity-js/core';

// Wat de inwoners, de medewerkers en het testbeheer in de specificaties van Inkomen kunnen (bijzondere-bijstand-*.feature; ADR-0047 en ADR-0050). Eigen
// poorten naast die van de Wmo en Jeugd, zoals Inkomen ook in de API een eigen context is. De drivers voeren ze uit.

/** De bevestiging na het aanvragen (R-060). Datums JJJJ-MM-DD. */
export interface BijstandBevestigd {
  readonly aanvraag: string;
  readonly ontvangenOp: string;
  readonly beslissingUiterlijk: string;
  /** Wat er nu gebeurt, zoals de inwoner het leest. */
  readonly vervolg: string;
}

export interface Bijstandskeuzes {
  readonly metPartner: boolean;
  readonly berichtenViaHetPortaal: boolean;
  /** Wat de inwoner over de partner zegt (R-098); zonder dit noemt die niemand. */
  readonly partner?: Partneropgave;
  /** In centen, met een partner van allebei samen; anders het bedrag van V-I1. */
  readonly maandinkomen?: number;
}

/** De partner bij naam, met de eigen geboortedatum of een andere; of waarom de inwoner niemand noemt. */
export type Partneropgave =
  { readonly naam: string; readonly geboortedatumKlopt: boolean } | { readonly nietGenoemdOm: 'zaak tussen partners' };
export type Toestemming = 'ja' | 'nee';

/** Wat een inwoner in het portaal met Inkomen doet. */
export abstract class VraagBijstandInHetPortaal extends Ability {
  abstract vraagAan(keuzes: Bijstandskeuzes): Promise<BijstandBevestigd>;
  /** Een poging die niet mag lukken: waarom het systeem de aanvraag weigert. */
  abstract redenVanWeigeren(keuzes: Bijstandskeuzes): Promise<string>;
  /** Als partner bij deze aanvraag (R-098). */
  abstract antwoordAlsPartner(aanvraag: string, toestemming: Toestemming): Promise<void>;
  /** Alles wat er op toestemming geven terugkomt, als tekst; zie `antwoordOpAanvraag`. */
  abstract antwoordOpToestemming(aanvraag: string): Promise<string>;
  abstract staatBijDeZaken(aanvraag: string): Promise<boolean>;
  abstract aantalAanvragen(): Promise<number>;
  /** Alles wat er op dit nummer terugkomt, als tekst: zo is het antwoord te vergelijken met dat op een ander nummer. */
  abstract antwoordOpAanvraag(aanvraag: string): Promise<string>;
  /** Een klein synthetisch bestand als het besluit van de Raad. */
  abstract voegBesluitVanDeRaadToe(aanvraag: string): Promise<void>;
  abstract aantalBesluitenVanDeRaad(aanvraag: string): Promise<number>;
  /** De datums in de ontvangstbevestiging bij de berichten, of null zonder bericht. */
  abstract ontvangstbevestigingBij(
    aanvraag: string,
  ): Promise<Pick<BijstandBevestigd, 'ontvangenOp' | 'beslissingUiterlijk'> | null>;
  /** Waar de gemeente bij deze aanvraag om vroeg; null als ze niets vroeg. */
  abstract gevraagdeStukken(aanvraag: string): Promise<GevraagdeStukken | null>;
  /** De laatste dag in de vraag om stukken bij de berichten, of null zonder bericht. */
  abstract vraagOmStukkenBij(aanvraag: string): Promise<string | null>;
  /** Het bekendgemaakte besluit bij de eigen aanvraag, of null zolang het er niet is. */
  abstract besluitBij(aanvraag: string): Promise<GelezenBesluit | null>;
  /** Hetzelfde besluit bij de berichten, of null zonder bericht. */
  abstract besluitberichtBij(aanvraag: string): Promise<GelezenBesluit | null>;
  /** Het laatste besluit dat na het eerste kwam (R-070), of null. */
  abstract laterBesluitBij(aanvraag: string): Promise<GelezenBesluit | null>;
}

/** Een besluit zoals de inwoner het leest. */
export interface GelezenBesluit {
  /** Wat de gemeente besluit, waarom, en hoe ze rekende, als tekst. */
  readonly tekst: string;
  /** JJJJ-MM-DD. */
  readonly bezwaarTot: string;
}

/** De stukken die de specificatie noemt. Een opgave is er alleen voor wat een brief niet zei (R-097), de toestemming als de partner nog niet antwoordde (R-098). */
export type Bijstandsstuk =
  'besluit van de Raad' | 'bewijs van inkomen' | 'opgave vermogen' | 'opgave rekeningnummer' | 'toestemming partner';

/** Een aanvraag op papier die per post kwam (R-097): ze noemt met wie de inwoner woont en het inkomen, maar geen vermogen en geen rekeningnummer. */
export interface Bijstandsbrief {
  readonly inwoner: string;
  /** JJJJ-MM-DD. */
  readonly ontvangenOp: string;
  /** De partner in de brief, die niet meetekende (R-098). */
  readonly partner?: string;
}

export interface GevraagdeStukken {
  /** JJJJ-MM-DD. */
  readonly uiterlijk: string;
  /** Hoeveel van de gevraagde stukken er nog niet zijn. */
  readonly ontbreken: number;
}

/** Wat een teamleider, een consulent, een besluitvormer en een uitkeringsadministrateur van Inkomen in de werkplek doen. Bedragen in centen, dagen JJJJ-MM-DD. */
export abstract class BehandelBijstand extends Ability {
  /** Als teamleider: wat er bij deze aanvraag staat in deze stap van het team, als tekst; null als ze er niet in ligt, `geweigerd` zonder de rol. */
  abstract inDeStap(aanvraag: string, stap: string): Promise<string | null>;
  /** De brief overnemen, als medewerker van Inkomen. Geeft de aanvraag die ontstaat, of `geweigerd` als de medewerker dit niet mag. */
  abstract neemBriefOver(brief: Bijstandsbrief): Promise<{ readonly aanvraag: string } | 'geweigerd'>;
  /** De dag van ontvangst en de uiterste beslisdatum, zoals de consulent ze ziet. */
  abstract datumsVan(aanvraag: string): Promise<Pick<BijstandBevestigd, 'ontvangenOp' | 'beslissingUiterlijk'>>;
  /** De aanvraag ligt nog bij niemand. */
  abstract geefAan(aanvraag: string, consulent: string): Promise<void>;
  abstract pakOp(aanvraag: string): Promise<void>;
  abstract vraagOmStukken(aanvraag: string, stukken: readonly Bijstandsstuk[], uiterlijk: string): Promise<void>;
  /** De gevraagde stukken die er zijn. */
  abstract ontvangenStukken(aanvraag: string): Promise<readonly string[]>;
  /** Alles wat er op dit nummer terugkomt, als tekst; zie `antwoordOpAanvraag` van de inwoner. */
  abstract antwoordOpAanvraag(aanvraag: string): Promise<string>;
  /** Nee op de eerste vraag van de beoordeling (R-063), en het voorstel om af te wijzen aanbieden. */
  abstract biedAfwijzingAan(aanvraag: string, toelichting: string, motivering: string): Promise<void>;
  /** Voorstellen de aanvraag niet te behandelen omdat gevraagde stukken uitbleven (R-063), en dat aanbieden. */
  abstract biedNietBehandelenAan(aanvraag: string, motivering: string): Promise<void>;
  /** Als besluitvormer: het aangeboden besluit vaststellen. */
  abstract stelBesluitVast(aanvraag: string): Promise<void>;
  /** Alles wat er op vaststellen terugkomt, als tekst. */
  abstract antwoordOpVaststellen(aanvraag: string): Promise<string>;
  abstract stuurBesluitTerug(aanvraag: string, reden: string): Promise<void>;
  /** Waarom de laatste versie terugkwam, of null. */
  abstract redenVanTerugsturen(aanvraag: string): Promise<string | null>;
  abstract legVerzendingVast(aanvraag: string, dag: string): Promise<void>;
  /** Het eerste besluit van de Raad met deze eigen bijdrage, van deze dag en die dag ontvangen. */
  abstract neemRaadsbesluitOver(aanvraag: string, eigenBijdrage: number, dag: string): Promise<void>;
  /** Waarom een medewerker deze aanvraag buiten het systeem behandelt (R-062); leeg als ze in de route past. */
  abstract redenenBuitenDeRoute(aanvraag: string): Promise<readonly string[]>;
  /** Wat de partner op papier schreef (R-098). */
  abstract legToestemmingVast(aanvraag: string, toestemming: Toestemming, dag: string): Promise<void>;
  /** Een poging om te rekenen: wat er nog niet bekend is; leeg als het kan. */
  abstract ontbreektVoorDeBerekening(aanvraag: string): Promise<readonly string[]>;
  /** Ja op elke vraag van de beoordeling (R-063). */
  abstract beantwoordAllesMetJa(aanvraag: string): Promise<void>;
  /** Rekenen zonder andere kosten, en de uitkomst vastleggen. Geeft de bijstand (R-067). */
  abstract bereken(aanvraag: string): Promise<number>;
  abstract biedToekenningAan(aanvraag: string, motivering: string): Promise<void>;
  /** Als uitkeringsadministrateur: de betaling bij deze aanvraag vrijgeven (R-069). */
  abstract geefBetalingVrij(aanvraag: string): Promise<void>;
  /** Hoe het met de betaling staat, of null zonder betaling. */
  abstract betaalstand(aanvraag: string): Promise<string | null>;
  /** Hoeveel stukken van na het besluit nog niet zijn beoordeeld (V-I34). */
  abstract aantalTeBeoordelenStukken(aanvraag: string): Promise<number>;
  /** Uit het stuk dat op beoordeling wacht: een nieuw besluit van de Raad met deze eigen bijdrage. */
  abstract neemNieuwRaadsbesluitOver(aanvraag: string, eigenBijdrage: number, dag: string): Promise<void>;
  /** De Raad betaalde de inwoner dit terug (R-070). */
  abstract legTeruggaveVast(aanvraag: string, bedrag: number, dag: string): Promise<void>;
  abstract biedTerugvorderingAan(aanvraag: string, bedrag: number, motivering: string): Promise<void>;
  /** Wat het sluiten van het dossier nu tegenhoudt (R-071); leeg als het kan. */
  abstract watSluitenTegenhoudt(aanvraag: string): Promise<readonly string[]>;
  abstract sluitDossier(aanvraag: string): Promise<void>;
  abstract inDeEigenWerkvoorraad(aanvraag: string): Promise<boolean>;
  /** Hoe dit dossier op de vernietigingslijst van het eigen team staat (R-073), of null als het er niet op staat. */
  abstract opDeVernietigingslijst(aanvraag: string): Promise<'wacht op controle' | 'akkoord' | null>;
  /** Alles wat er op de vernietigingslijst terugkomt, als tekst. */
  abstract antwoordOpVernietigingslijst(): Promise<string>;
  abstract zonderUitVanVernietigen(aanvraag: string, uitzondering: UitzonderingVanVernietigen): Promise<void>;
  /** Voor een dossier dat al is uitgezonderd: een andere laatste dag, met een eigen reden. */
  abstract kiesAndereLaatsteDag(aanvraag: string, uitzondering: UitzonderingVanVernietigen): Promise<void>;
  /** Zoals het in het overzicht van uitgezonderde dossiers staat, of null als het er niet in staat. */
  abstract uitzonderingVan(aanvraag: string): Promise<UitzonderingVanVernietigen | null>;
  /** `nagegaan`: de teamleider verklaart dat er geen bezwaar of beroep loopt. */
  abstract geefAkkoordOpVernietigen(aanvraag: string, nagegaan: boolean): Promise<'vastgelegd' | 'geweigerd'>;
}

/** Een uitzondering van vernietigen, zoals de teamleider haar ziet. */
export interface UitzonderingVanVernietigen {
  /** JJJJ-MM-DD. */
  readonly totEnMet: string;
  readonly reden: string;
}

export type Inkomensrol = 'inkomensteamleider' | 'inkomensconsulent';

/** Testgegevens klaarzetten en vastleggingen lezen waar geen scherm voor is; het testbeheer, geen gebruiker. */
export abstract class BeheerInkomenstestgegevens extends Ability {
  /** Het team waar aanvragen terechtkomen, wie besluiten ondertekent, en een vermogensgrens voor vandaag. */
  abstract laatAanvragenToe(gemeente: string): Promise<void>;
  /** De bedragen en het beleid waar een berekening van vandaag op rust (R-065 en R-066). */
  abstract legRekenbeleidVast(gemeente: string): Promise<void>;
  /** Leden van het team waar aanvragen terechtkomen. */
  abstract maakLid(gemeente: string, leden: Readonly<Record<string, Inkomensrol>>): Promise<void>;
  /** De gemeente vroeg om een bewijs van inkomen, en gisteren was de laatste dag om het te sturen. */
  abstract laatTermijnVoorbijgaan(gemeente: string, aanvraag: string): Promise<void>;
  /** Een afgewezen aanvraag van dit team, die zes jaar geleden is gesloten. Geeft het ID. */
  abstract dossierVanZesJaarGeleden(gemeente: string): Promise<string>;
  abstract bestaatDossier(gemeente: string, aanvraag: string): Promise<boolean>;
  /** De handelingen in de audittrail van deze gebruiker op deze aanvraag, met het doel. */
  abstract auditOver(
    gemeente: string,
    aanvraag: string,
    wie: string,
  ): Promise<readonly { readonly handeling: string; readonly doel: string }[]>;
  /** Na elk scenario: wat het aan het team veranderde, gaat weer terug. */
  abstract ruimOp(): Promise<void>;
}
