import { Ability } from '@serenity-js/core';

// Wat de medewerkers, de ouders en het testbeheer in de specificaties van Jeugd kunnen (jeugdhulp-aanvragen.feature;
// ADR-0042 tot en met ADR-0044). Eigen poorten naast die van de Wmo (`poorten.ts`), zoals Jeugd ook in de API een eigen
// context is. De drivers voeren ze uit.

/** Synthetische teksten met een eigen woord, zodat een scenario kan toetsen waar ze niet terechtkomen (testen.md). */
export const TEKSTEN = {
  hulpvraag: 'Synthetisch: HULPVRAAGTEKST van een ouder.',
  beoordeling: 'Synthetisch: BEOORDELINGSTEKST van de consulent.',
  motivering: 'Synthetisch: MOTIVERINGSTEKST van de consulent.',
  toelichting: 'Synthetisch: TOELICHTINGSTEKST van de consulent.',
  afwijking: 'Synthetisch: AFWIJKINGSTEKST van de consulent.',
  reactie: 'Synthetisch: REACTIETEKST van een ouder.',
  stuk: 'Synthetisch: STUKTEKST van de consulent.',
  waaromDoorgestuurd: 'Synthetisch: DOORSTUURTEKST van de consulent.',
} as const;

/** Geweigerd, met de reden zoals het platform hem noemt. */
export interface Geweigerd {
  readonly geweigerd: string;
}

export type AndereOuderUitkomst = 'geen bezwaar gebleken' | 'bezwaar' | 'niet bereikt';

/** Wat de gemeente de ouder vraagt voordat zij afwijst (R-094): wat er afwijkt, en tot en met wanneer (JJJJ-MM-DD). */
export interface JeugdreactievraagVoorDeOuder {
  readonly afwijking: string;
  readonly uiterlijk: string;
}

/** Wat de gemeente de ouder vraagt omdat de aanvraag niet compleet is (R-094): wat er ontbreekt, en tot en met wanneer (JJJJ-MM-DD). */
export interface JeugdaanvulvraagVoorDeOuder {
  readonly stukken: readonly string[];
  readonly uiterlijk: string;
}

/** Hoe het met de toegekende hulp verder gaat als de toewijzing niet als bericht slaagde (R-044, R-045). */
export interface JeugdhulpAfronding {
  readonly uitkomst: string;
  readonly toelichting: string;
}

/** Een aanvraag zoals de jeugdconsulent haar ziet; alleen wat de scenario's toetsen. */
export interface JeugdzaakVoorDeConsulent {
  readonly taken: readonly string[];
  /** De stand van de toewijzing aan de aanbieder, of null zonder toewijzing. */
  readonly toewijzing: string | null;
  /** Hoe het met de hulp verder ging, zoals de consulent het vastlegde; de nieuwste eerst. */
  readonly afrondingen: readonly JeugdhulpAfronding[];
}

export interface JeugddossierVoorDeConsulent {
  readonly gesloten: boolean;
  readonly bewaartermijnJaren: number | null;
  /** JJJJ-MM-DD */
  readonly bezwaarTot: string | null;
}

/** Wat een medewerker met Jeugd doet, en wat hij van het andere domein te zien krijgt. */
/** Naar welke gemeente de aanvraag ging, op welke dag (JJJJ-MM-DD) en waarom (R-095). */
export interface Jeugddoorsturing {
  readonly naar: string;
  readonly op: string;
  readonly reden: string;
}

/** Hoe de zaak begon, en wanneer er uiterlijk een antwoord of besluit moet zijn (JJJJ-MM-DD; null als de termijn stilstaat). */
export interface ZaakInDeTeamlijst {
  readonly naVerwijzing: boolean;
  readonly uiterlijk: string | null;
}

/** Waarom de consulent de zaak sluit (R-096); bij `dubbel` met de aanvraag die doorloopt. */
export type Jeugdsluitwijze =
  { readonly reden: 'dubbel'; readonly aanvraagDieDoorloopt: string } | { readonly reden: 'overleden' };

export abstract class WerkMetJeugd extends Ability {
  /** Als teamleider: wat er bij deze aanvraag staat in deze stap van het team, als tekst; null als ze er niet in ligt, `geweigerd` zonder de rol. */
  abstract inDeStap(aanvraag: string, stap: string): Promise<string | null>;
  abstract pakOp(aanvraag: string): Promise<void>;
  /** Alles wat er op dit nummer terugkomt, als tekst: zo is het antwoord te vergelijken met dat op een ander nummer. */
  abstract antwoordOpAanvraag(aanvraag: string): Promise<string>;
  /** Hetzelfde voor een melding van de Wmo. */
  abstract antwoordOpMelding(melding: string): Promise<string>;
  /** De eigen werkvoorraad en taken van een domein, als tekst. */
  abstract eigenWerk(domein: 'Wmo' | 'Jeugd'): Promise<string>;
  abstract zaak(aanvraag: string): Promise<JeugdzaakVoorDeConsulent>;
  abstract dossier(aanvraag: string): Promise<JeugddossierVoorDeConsulent>;
  abstract legUitkomstAndereOuderVast(aanvraag: string, uitkomst: AndereOuderUitkomst, dag: string): Promise<void>;
  /** Slaat de beoordeling op; de tweede keer als nieuwe versie. */
  abstract beoordeel(aanvraag: string): Promise<'opgeslagen' | 'geweigerd'>;
  /** Voegt een document toe en geeft het vrij; geeft het ID. */
  abstract deelDocument(aanvraag: string): Promise<string>;
  /** De woonplaats, een volledige beoordeling en een volledig concept, en dan aanbieden. */
  abstract bereidToekenningVoorEnBiedAan(aanvraag: string): Promise<void>;
  /** De woonplaats, een volledige beoordeling en een concept dat afwijst omdat het gezin het zelf of met anderen oplost (R-093). */
  abstract bereidAfwijzingVoor(aanvraag: string, steuntOpAfwijkendeGegevens: boolean): Promise<void>;
  /** Biedt het laatste concept aan; of waarom het niet mag. */
  abstract biedBesluitAan(aanvraag: string): Promise<'aangeboden' | Geweigerd>;
  /** Vraagt de ouder om te reageren voordat de gemeente afwijst; of waarom de vraag niet uitgaat (R-094). */
  abstract vraagReactie(aanvraag: string, vraag: JeugdreactievraagVoorDeOuder): Promise<'gevraagd' | Geweigerd>;
  /** Wat de ouder op `dag` (JJJJ-MM-DD) per telefoon zei. */
  abstract legReactieVast(aanvraag: string, dag: string, inhoud: string): Promise<void>;
  /** De ouder stemde op `eersteDag` per e-mail in met uitstel; geeft de nieuwe uiterste beslisdatum (alle JJJJ-MM-DD). */
  abstract legUitstelVast(aanvraag: string, eersteDag: string, laatsteDag: string): Promise<string>;
  /** Vraagt de ouder om wat er nog ontbreekt bij de aanvraag (R-094). */
  abstract vraagAanvulling(aanvraag: string, vraag: JeugdaanvulvraagVoorDeOuder): Promise<void>;
  /** Legt vast dat het enige gevraagde stuk op `dag` (JJJJ-MM-DD) per e-mail binnenkwam (R-094). */
  abstract legAanvullingVast(aanvraag: string, dag: string): Promise<void>;
  /** Een concept om de aanvraag niet te behandelen; zonder woonplaats en beoordeling, want die hoeven dan niet (R-094). */
  abstract bereidNietBehandelenVoor(aanvraag: string): Promise<void>;
  /** De aanvragen waarvan het besluit op de besluitvormer wacht. */
  abstract aanvragenTerVaststelling(): Promise<readonly string[]>;
  /** Wat de besluitvormer bij het aangeboden besluit leest, als tekst. */
  abstract besluitTerVaststelling(aanvraag: string): Promise<string>;
  /** Geeft de laatste dag voor bezwaar (JJJJ-MM-DD; null als het besluit nog op de post moet), of waarom het niet mag. */
  abstract stelVast(aanvraag: string): Promise<{ readonly bezwaarTot: string | null } | Geweigerd>;
  /** Stuurt het aangeboden besluit terug naar de consulent (R-043). */
  abstract stuurBesluitTerug(aanvraag: string, reden: string): Promise<void>;
  /** De reden waarom het besluit is teruggestuurd, zoals de consulent haar leest; null als er opnieuw is aangeboden. */
  abstract redenVanHetTerugsturen(aanvraag: string): Promise<string | null>;
  /** Opent de brief met het vastgestelde besluit, en legt vast dat hij op `dag` (JJJJ-MM-DD) is verstuurd. */
  abstract verstuurBesluitPerPost(aanvraag: string, dag: string): Promise<{ readonly brief: string }>;
  /** De ouder trok de aanvraag op `dag` (JJJJ-MM-DD) per telefoon in; of waarom het niet mag (R-049). */
  abstract legIntrekkenVast(aanvraag: string, dag: string): Promise<'ingetrokken' | Geweigerd>;
  /** Legt vast dat het kind zijn woonplaats in een andere gemeente heeft, om het woonadres (R-047). */
  abstract legWoonplaatsElders(aanvraag: string): Promise<void>;
  /** Legt vast dat de aanvraag naar een andere gemeente is doorgestuurd; of waarom dat niet mag (R-095). */
  abstract stuurDoor(aanvraag: string, doorsturing: Jeugddoorsturing): Promise<'doorgestuurd' | Geweigerd>;
  /** Sluit de zaak zonder besluit (R-096); geeft het zaaknummer dat de consulent opgaf, of null. */
  abstract sluitZaak(aanvraag: string, waarom: Jeugdsluitwijze): Promise<string | null>;
  /** Opent een gesloten zaak weer (R-096). */
  abstract heropenZaak(aanvraag: string): Promise<void>;
  abstract verstuurToewijzingOpnieuw(aanvraag: string): Promise<void>;
  /** Trekt het wachtende bericht aan de aanbieder in, en zegt hoe het met de hulp verder gaat (R-044). */
  abstract rondToewijzingZelfAf(aanvraag: string, afronding: JeugdhulpAfronding): Promise<void>;
  /** Sluit de open taak over de toewijzing af; of waarom het niet mag (R-045). */
  abstract sluitToewijzingstaakAf(aanvraag: string, afronding: JeugdhulpAfronding): Promise<'afgesloten' | Geweigerd>;
  abstract sluitDossier(
    aanvraag: string,
  ): Promise<'gesloten' | (Geweigerd & { readonly openstaand: readonly string[] })>;
  /** Als teamleider: de zaak in de lijst van het team; null als ze er niet in staat (R-111, R-112). */
  abstract inDeTeamlijst(aanvraag: string): Promise<ZaakInDeTeamlijst | null>;
  /** Als teamleider: waarom er van het verzoek met deze referentie geen zaak kwam; null als het niet in de lijst staat (R-110). */
  abstract verzoekZonderZaak(referentie: string): Promise<string | null>;
  /** Beantwoordt de drie vragen over de verwijzing: de woonplaats en de verwijzing met ja, en of het verzoek binnen het contract past (R-113). */
  abstract toetsVerwijzing(aanvraag: string, pastBinnenHetContract: boolean): Promise<void>;
  /** Vraagt de bron wie het gezag heeft; geen uitkomst is een fout (R-114). */
  abstract vraagGezagOp(aanvraag: string): Promise<void>;
  /** Slaat een volledig concept op dat toekent wat de aanbieder vroeg (R-114). */
  abstract bereidToekenningNaVerwijzingVoor(aanvraag: string): Promise<void>;
  /** Opent de brief met het vastgestelde besluit aan deze ouder; geeft de tekst. */
  abstract openBriefAan(aanvraag: string, ouder: string): Promise<string>;
  /** Legt vast dat alle brieven op `dag` (JJJJ-MM-DD) zijn verstuurd; of waarom dat nog niet kan. */
  abstract legVerzendingVast(aanvraag: string, dag: string): Promise<'vastgelegd' | Geweigerd>;
  /** De teamleider geeft de aanvraag van de ene consulent aan de andere. */
  abstract herverdeel(aanvraag: string, van: string, naar: string): Promise<void>;
}

/** De bevestiging na het aanvragen (R-037, R-038). Datums JJJJ-MM-DD. */
export interface JeugdaanvraagBevestigd {
  readonly aanvraag: string;
  readonly ontvangenOp: string;
  readonly beslissingUiterlijk: string;
  readonly vertrouwenspersoon: string;
}

/** Het besluit zoals de ouder het in het bericht leest (R-043). */
export interface JeugdbesluitVoorDeOuder {
  readonly bericht: string;
  readonly kind: string;
  /** JJJJ-MM-DD */
  readonly bezwaarTot: string;
  /** Het hele bericht. */
  readonly tekst: string;
}

/** De bevestiging dat de aanvraag is ingetrokken, zoals de ouder die in het bericht leest (R-049). */
export interface JeugdintrekkingVoorDeOuder {
  readonly kind: string;
  /** JJJJ-MM-DD */
  readonly ingetrokkenOp: string;
}

/** De bevestiging dat de aanvraag is doorgestuurd, zoals de ouder die in het bericht leest (R-095). */
export interface JeugddoorsturingVoorDeOuder extends Jeugddoorsturing {
  readonly kind: string;
}

/** De bevestiging dat de zaak is gesloten, zoals de ouder die in het bericht leest (R-096). */
export interface JeugdsluitingVoorDeOuder {
  /** JJJJ-MM-DD */
  readonly geslotenOp: string;
  readonly reden: string;
}

/** Wat een ouder in het portaal met Jeugd doet. */
export abstract class VraagJeugdhulpInHetPortaal extends Ability {
  /** Voor welke kinderen het portaal nu een aanvraag aanbiedt, op voornaam. */
  abstract kinderen(): Promise<readonly string[]>;
  /** Vraagt aan, met of zonder instemming met berichten via het portaal. */
  abstract vraagAan(kind: string, instemming: boolean): Promise<JeugdaanvraagBevestigd>;
  /** Een poging voor een kind dat het portaal deze ouder misschien niet aanbiedt. */
  abstract probeerAanTeVragen(kind: string): Promise<'aangevraagd' | 'geweigerd'>;
  /** Bij de eigen aanvraag later alsnog kiezen voor berichten in het portaal (R-037). */
  abstract stemAlsnogIn(aanvraag: string): Promise<void>;
  abstract staatBijDeZaken(aanvraag: string): Promise<boolean>;
  /** Alles wat er op dit nummer terugkomt, als tekst. */
  abstract antwoordOpAanvraag(aanvraag: string): Promise<string>;
  /** De soorten berichten over deze aanvraag, de nieuwste eerst. */
  abstract berichtenOver(aanvraag: string): Promise<readonly string[]>;
  abstract besluitBij(aanvraag: string): Promise<JeugdbesluitVoorDeOuder | null>;
  /** De vraag om een reactie bij de berichten, of null (R-094). */
  abstract reactievraagBij(aanvraag: string): Promise<JeugdreactievraagVoorDeOuder | null>;
  /** De vraag om een aanvulling bij de berichten, of null (R-094). */
  abstract aanvulvraagBij(aanvraag: string): Promise<JeugdaanvulvraagVoorDeOuder | null>;
  /** De uiterste beslisdatum volgens de eigen aanvraag (JJJJ-MM-DD), of null. */
  abstract beslissingUiterlijk(aanvraag: string): Promise<string | null>;
  /** De dag waarop het besluit volgens de eigen aanvraag op de post ging (JJJJ-MM-DD), of null. */
  abstract besluitVerstuurdOp(aanvraag: string): Promise<string | null>;
  /** De bevestiging van het intrekken bij de berichten, of null. */
  abstract intrekkingBij(aanvraag: string): Promise<JeugdintrekkingVoorDeOuder | null>;
  /** De dag waarop de aanvraag volgens de eigen aanvraag is ingetrokken (JJJJ-MM-DD), of null. */
  abstract ingetrokkenOp(aanvraag: string): Promise<string | null>;
  /** De bevestiging van het doorsturen bij de berichten, of null. */
  abstract doorsturingBij(aanvraag: string): Promise<JeugddoorsturingVoorDeOuder | null>;
  /** De bevestiging dat de zaak is gesloten bij de berichten, of null. */
  abstract sluitingBij(aanvraag: string): Promise<JeugdsluitingVoorDeOuder | null>;
  /** De dag waarop de aanvraag volgens de eigen aanvraag is doorgestuurd (JJJJ-MM-DD), of null. */
  abstract doorgestuurdOp(aanvraag: string): Promise<string | null>;
  /** De ID's van de gedeelde documenten bij de aanvraag. */
  abstract gedeeldeDocumenten(aanvraag: string): Promise<readonly string[]>;
  abstract haalDocumentOp(aanvraag: string, document: string): Promise<'opgehaald' | 'geweigerd'>;
}

/** Wat de nagebootste gezagsbron over een kind zegt; de gezagsdragers op naam. */
export interface Gezag {
  readonly soort: 'eenhoofdig ouderlijk gezag' | 'gezamenlijk ouderlijk gezag' | 'niet te bepalen';
  readonly gezagsdragers: readonly string[];
}

export type Jeugdketengedrag = 'goedkeuren' | 'afkeuren' | 'transportfout';

export interface BerichtVoorDeJeugdhulpaanbieder {
  /** Een kort nummer; niet geheim. */
  readonly kenmerk: string;
  readonly inhoud: string;
  /** Nam de keten het aan? Zo niet, dan heeft de aanbieder het niet. */
  readonly aangenomen: boolean;
  readonly retour: 'goedgekeurd' | 'afgekeurd' | null;
}

export interface JeugdtoewijzingInDeWachtrij {
  readonly toewijzingsnummer: number;
  /** In de volgorde waarin ze zijn gemaakt. */
  readonly berichten: readonly BerichtVoorDeJeugdhulpaanbieder[];
}

/** De naam en het BSN zoals ze in een bericht aan de aanbieder horen te staan; alleen om te vergelijken. */
export interface PersoonInHetBericht {
  readonly bsn: string;
  readonly geslachtsnaam: string;
}

/** Testgegevens klaarzetten en vastleggingen lezen waar geen scherm voor is; het testbeheer, geen gebruiker. */
export abstract class BeheerJeugdtestgegevens extends Ability {
  /** Het Jeugdteam waar aanvragen terechtkomen, met deze leden. */
  abstract zetJeugdteam(gemeente: string, teamleider: string, consulenten: readonly string[]): Promise<void>;
  abstract laatDeGezagsbronZeggen(kind: string, gezag: Gezag): Promise<void>;
  /** Zet in de administratie van de gemeente een andere geboortedatum (JJJJ-MM-DD); `ruimOp` zet de oude terug. */
  abstract geefGeboortedatum(kind: string, geboortedatum: string): Promise<void>;
  /** De laatste dag waarop hulp van deze aanbieders nog kan ingaan (JJJJ-MM-DD); `ruimOp` zet de oude terug. */
  abstract laatAanbiedersStoppen(gemeente: string, laatsteDag: string): Promise<void>;
  abstract wijsToe(gemeente: string, aanvraag: string, consulent: string): Promise<void>;
  /**
   * Zet een verzoek klaar zoals een aanbieder het na een verwijzing door de huisarts stuurt, voor een kind op naam of een kind dat de BRP niet
   * kent. Geeft de referentie van de aanbieder (R-110).
   */
  abstract stuurVerzoekVanEenAanbieder(gemeente: string, kind: string | 'onbekend'): Promise<string>;
  /** Wacht tot het verzoek is verwerkt; geeft de zaak, of null als er geen van kwam. Een verzoek dat niet op tijd is verwerkt, is een fout. */
  abstract wachtOpDeZaakVan(gemeente: string, referentie: string, wachtMs: number): Promise<string | null>;
  /** Zet de vraag om een aanvulling zo ver terug dat de laatste dag gisteren was (R-094). */
  abstract laatAanvultermijnVerstrijken(gemeente: string, aanvraag: string): Promise<void>;
  abstract aantalAanvragenVoor(kind: string): Promise<number>;
  abstract stuurDeNagebootsteKeten(gemeente: string, aanvraag: string, gedrag: Jeugdketengedrag): Promise<void>;
  abstract toewijzingBij(gemeente: string, aanvraag: string): Promise<JeugdtoewijzingInDeWachtrij | null>;
  /** Wacht tot er zoveel berichten zijn en het laatste een retourbericht heeft; onwaar als dat niet op tijd is. */
  abstract wachtOpHetRetourbericht(
    gemeente: string,
    aanvraag: string,
    berichten: number,
    wachtMs: number,
  ): Promise<boolean>;
  /** Er gaat geen e-mail meer over deze aanvraag: wat nog open stond, telt als niet verstuurd zonder adres. */
  abstract rondDeEmailsAf(gemeente: string, aanvraag: string): Promise<void>;
  /** De handelingen in de audittrail van deze gebruiker op deze aanvraag, met het doel. */
  abstract auditOver(
    gemeente: string,
    aanvraag: string,
    wie: string,
  ): Promise<readonly { readonly handeling: string; readonly doel: string }[]>;
  abstract persoon(naam: string): PersoonInHetBericht;
  /** Haalt weg wat een scenario veranderde: wat de bron zegt, een geboortedatum en de toegevoegde teamleden. */
  abstract ruimOp(): Promise<void>;
}
