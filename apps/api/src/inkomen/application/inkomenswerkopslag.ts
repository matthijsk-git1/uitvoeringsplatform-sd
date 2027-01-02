import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import type { Betalingopslag } from './betalingopslag.js';
import type { Vernietigingslijstopslag } from './vernietigingslijstopslag.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Herverdeelreden } from '../../herverdeling/domain/reden.js';
import type { OpenKennisgeving } from '../../kennisgeving/domain/kennisgeving.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type { Aanvulverzoek, OntvangenStuk } from '../domain/aanvulling.js';
import type { Bekendmaking, BekendmakingVoorDeConsulent } from '../domain/bekendmaking.js';
import type { Beoordeling } from '../domain/beoordeling.js';
import type { Inkomenscategorie } from '../domain/bewaring.js';
import type { Bijstandsberekening, OpgegevenBedrag } from '../domain/bijstandsberekening.js';
import type { Centen } from '../domain/centen.js';
import type { Inkomensdocumentsoort } from '../domain/document.js';
import type { Draagkrachtperiode, PeriodeVanPersonen } from '../domain/draagkrachtperiode.js';
import type { Besluitkern, Besluitkeuzes, Ondertekening, VastgesteldBesluit } from '../domain/inkomensbesluit.js';
import type { Inkomensfeit, VastgelegdFeit } from '../domain/inkomensfeit.js';
import type { Parameterrij } from '../domain/parameters.js';
import type { Raadsbesluit } from '../domain/raadsbesluit.js';
import type { HuidigeToewijzing } from '../domain/toewijzen.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { NieuwInkomensbericht } from './inkomensbericht.js';
import type { Aanvullingenlezer, Inkomensaanvraag, Inkomensdocument, Vastlegging } from './inkomensopslag.js';
import type { AfgerondeAanvraag } from '../domain/verloop.js';

// Poort naar de tabellen van Inkomen voor de medewerkers (R-072; ADR-0050). Los van die van de inwoner: wat de portaalroutes gebruiken, kan geen
// werkvoorraad lezen. Alleen lezen en toevoegen.

/** Een aanvraag met wie haar nu heeft; null als ze nog niet is toegewezen. */
export interface AanvraagMetToewijzing extends Inkomensaanvraag {
  readonly toewijzing: HuidigeToewijzing | null;
  /** Wanneer de consulent het dossier sloot, ISO; null als het nog open is, of vanzelf weer open ging (R-071). */
  readonly geslotenOp: string | null;
}

/** Wanneer er iets met een aanvraag gebeurde waaruit volgt in welke stap ze ligt (R-085); ISO-tijdstippen, of null als het niet gebeurde. */
export interface Stapmomenten {
  readonly eersteConsulent: string | null;
  /** De laatste keer dat het besluit op de aanvraag is aangeboden, ook als die aanbieding niet meer geldt. */
  readonly aangeboden: string | null;
  readonly teruggestuurd: string | null;
  readonly vastgesteld: string | null;
  /** Hetzelfde voor een later besluit (ADR-0047). */
  readonly laterAangeboden: string | null;
  readonly laterTeruggestuurd: string | null;
  /** Wanneer het financiële systeem de laatste keer weigerde of een betaling terugkwam (R-069). */
  readonly nietBetaald: string | null;
  /** Wanneer er een vervangende opdracht kwam. */
  readonly vervangendeOpdracht: string | null;
}

/** Wat er klaar is sinds een dag: besluiten die bekend werden, en betalingen die zijn uitgevoerd (R-085). */
export interface AfgerondeAanvragen {
  readonly besluiten: readonly (AfgerondeAanvraag & { readonly team: string })[];
  readonly betalingen: readonly {
    readonly team: string;
    readonly bekendOp: Kalenderdatum;
    readonly uitgevoerdOp: Kalenderdatum;
  }[];
}

export interface NieuweToewijzing {
  readonly aanvraag: string;
  readonly nummer: number;
  readonly consulent: string;
  /** Null als er niemand was van wie de aanvraag wegging. */
  readonly reden: Herverdeelreden | null;
  readonly toelichting: string | null;
  readonly actor: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Eén opgeslagen versie van de beoordeling. */
export interface Beoordelingsversie {
  readonly versie: number;
  readonly beoordeling: Beoordeling;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Een vastgelegde berekening (R-067): ze verandert nooit meer. */
export interface NieuweBerekening {
  readonly volgnummer: number;
  /** De volgnummers van de gebruikte feiten, oplopend. */
  readonly feiten: readonly number[];
  readonly berekening: Bijstandsberekening;
}

export interface BewaardeBerekening extends NieuweBerekening {
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Waar een besluit op rust: de versie van de beoordeling, de berekening als er is gerekend, en het laatste feit dat er toen was. */
export interface Onderbouwing {
  readonly beoordeling: number;
  readonly berekening: number | null;
  readonly feit: number;
}

/** Bij welk besluit in de reeks (ADR-0047), en welke versie van het concept. */
export interface Besluitversie {
  readonly volgnummer: number;
  readonly versie: number;
}

export interface Besluitconcept extends Besluitversie {
  readonly kern: Besluitkern;
  readonly keuzes: Besluitkeuzes;
  readonly rustOp: Onderbouwing;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Een aanbieding geldt voor één versie en voor wie er toen namens de gemeente ondertekende. */
export interface Inkomensaanbieding extends Besluitversie {
  readonly ondertekening: Ondertekening;
}

/** De besluitvormer stuurde een aangeboden versie terug. De reden is vrije tekst over een inwoner: nooit loggen. */
export interface Inkomensterugsturing extends Besluitversie {
  readonly reden: string;
}

/** Een besluit zoals het wordt opgeslagen; het verandert nooit meer. */
export interface NieuwInkomensbesluit extends Besluitversie {
  readonly besluit: VastgesteldBesluit;
  /** Welke versie van het programma draaide, en in welke rol de medewerker besloot (AUD-073). */
  readonly programmaversie: string;
  readonly rol: string;
}

/** Hoort bij een besluit dat er al staat. */
export interface NieuweBekendmaking extends Bekendmaking {
  /** Het volgnummer van het besluit. */
  readonly volgnummer: number;
}

/** Een andere dag van verzending in de plaats van de vorige (V-I33). */
export interface NieuweVerzendverbetering extends NieuweBekendmaking {
  /** 1 bij de eerste verbetering. */
  readonly nummer: number;
  readonly reden: string;
}

/** Wat een vastgesteld besluit met de draagkracht van de inwoner doet (R-065): alles samen, in de transactie van het besluit. */
export interface NieuwDraagkrachtverbruik {
  /** De aanvrager, en de partner als die bij de aanvraag staat: de periode is van beiden samen (R-099). */
  readonly personen: readonly string[];
  readonly periode: Draagkrachtperiode;
  /** Het volgnummer van het besluit, en de berekening waar het op rust. */
  readonly besluit: number;
  readonly berekening: number;
  /** Null als de vaststelling die er al stond, blijft gelden. */
  readonly vaststelling: { readonly volgnummer: number; readonly bedrag: Centen; readonly reden: string | null } | null;
  /** Wat de inwoner van de kosten van deze aanvraag zelf draagt. */
  readonly eigenKosten: Centen;
  /** Andere bijzondere kosten die de consulent opgaf. */
  readonly andereKosten: readonly OpgegevenBedrag[];
}

/** Een vastgesteld besluit in de reeks bij een aanvraag (ADR-0047). */
export interface BesluitInDeReeks {
  readonly volgnummer: number;
  readonly besluit: VastgesteldBesluit;
  /** Undefined zolang het nog verstuurd moet worden. */
  readonly bekendmaking: BekendmakingVoorDeConsulent | undefined;
}

export interface Besluitstukken {
  /** De laatste versie. */
  readonly concept: Besluitconcept | undefined;
  /** Alleen als de laatste versie is aangeboden. */
  readonly aanbieding: Inkomensaanbieding | undefined;
  /** Is er ooit een versie aangeboden? Zo niet, dan bestaat dit besluit voor de besluitvormer niet. */
  readonly ooitAangeboden: boolean;
  /** Alleen als de laatste versie is teruggestuurd. */
  readonly terugsturing: (Inkomensterugsturing & { readonly tijdstip: string }) | undefined;
  readonly besluit: VastgesteldBesluit | undefined;
  /** Hoe en wanneer het besluit is bekendgemaakt; undefined zolang het nog verstuurd moet worden. */
  readonly bekendmaking: BekendmakingVoorDeConsulent | undefined;
  /** Wie beoordeelde, rekende, een feit vastlegde, een versie opsloeg of aanbood. */
  readonly voorbereiders: readonly string[];
}

/** De inwoner meldde zich al vóór de aanvraag (R-060). */
export interface EerdereMelding {
  readonly gemeldOp: Kalenderdatum;
  readonly reden: string;
}

/** De consulent handelde een feit van na de toekenning af. De toelichting is vrije tekst over een inwoner: nooit loggen. */
export interface Afhandeling {
  readonly toelichting: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Een stuk is beoordeeld: het gaf een nieuw feit, of de consulent zegt in vrije tekst waarom niet. Precies een van de twee. */
export type Stukafhandeling =
  { readonly toelichting: string; readonly feit: null } | { readonly toelichting: null; readonly feit: number };

/** Een stuk dat na het eerste besluit binnenkwam (V-I34). */
export interface NakomendStuk {
  readonly id: string;
  readonly soort: Inkomensdocumentsoort;
  readonly herkomst: Inkomensdocument['herkomst'];
  /** ISO-tijdstip. */
  readonly toegevoegdOp: string;
  /** Null zolang de consulent er nog naar moet kijken. */
  readonly afgehandeld: (Stukafhandeling & { readonly tijdstip: string }) | null;
}

/** Het dossier gaat dicht, met wat er dan ligt: het laatste feit en de laatste betaalopdracht. Zijn die er later niet meer de laatste, dan is het weer open. */
export interface NieuweSluiting extends Vastgelegd {
  readonly feit: number;
  /** Het kenmerk van de betaalopdracht; null als er niets te betalen was. */
  readonly betaling: string | null;
}

/** Wie iets over een aanvraag vastlegt, en wanneer (ISO). */
export interface Vastgelegd {
  readonly aanvraag: string;
  readonly actor: string;
  readonly tijdstip: string;
}

export interface TeamVanInkomen {
  readonly id: string;
  readonly naam: string;
}

export interface ConsulentVanEenTeam {
  readonly team: string;
  readonly id: string;
  /** De weergavenaam, of null als de medewerker er geen heeft (ADR-0034). */
  readonly naam: string | null;
}

export interface Inkomenswerkopslag extends Aanvullingenlezer, Betalingopslag, Vernietigingslijstopslag {
  /**
   * De lock op het team, dezelfde als die van het beheer: een lidmaatschap eindigt niet terwijl iemand toewijst (ADR-0033; R-023, BH8). Altijd
   * vóór de lock op een aanvraag.
   */
  vergrendelTeam(team: string): Promise<void>;
  /**
   * De lock op de draagkracht van één inwoner (R-065; ADR-0048): twee aanvragen van dezelfde inwoner wachten daarop op elkaar. Altijd vóór de lock op een
   * aanvraag.
   */
  vergrendelInwoner(persoon: string): Promise<void>;
  /** De lock op één aanvraag, vóór elke handeling die iets toevoegt (LES-0015). */
  vergrendelAanvraag(aanvraag: string): Promise<void>;
  aanvraag(id: string): Promise<AanvraagMetToewijzing | undefined>;
  /** De aanvragen die nu aan deze consulent zijn toegewezen, zonder de gesloten dossiers. */
  aanvragenBij(consulent: string): Promise<readonly AanvraagMetToewijzing[]>;
  /** Ook zonder de gesloten dossiers: die groeien elk jaar, en er is niets te verdelen. */
  aanvragenInTeams(teams: readonly string[]): Promise<readonly AanvraagMetToewijzing[]>;
  /** De teams van Inkomen waarvan deze medewerker inkomensteamleider is. */
  teamsGeleidDoor(medewerker: string): Promise<readonly TeamVanInkomen[]>;
  /** De inkomensconsulenten van deze teams. */
  consulentenVan(teams: readonly string[]): Promise<readonly ConsulentVanEenTeam[]>;
  /** De berichten bij aanvragen van deze teams waarvan de kennisgeving nog niet is afgerond. */
  openKennisgevingen(teams: readonly string[]): Promise<readonly OpenKennisgeving[]>;
  /** Is er een bericht aan de inwoner van deze aanvraag waarvan de kennisgeving nog niet is afgerond? */
  heeftOpenMail(aanvraag: string): Promise<boolean>;
  /** Een dossier kan na een nieuw feit nog een keer sluiten, met een eigen rij. */
  voegSluitingToe(sluiting: NieuweSluiting): Promise<void>;
  /** De bewaartermijnen van Inkomen in deze gemeente; nooit die van een ander domein (R-071). */
  bewaarcategorieen(): Promise<readonly Inkomenscategorie[]>;
  voegToewijzingToe(toewijzing: NieuweToewijzing): Promise<void>;
  voegOppakkingToe(aanvraag: string, nummer: number, tijdstip: string): Promise<void>;
  wieIs(persoon: string): Promise<PersoonInHetKort | null>;
  /** Op volgorde van vastleggen. */
  feiten(aanvraag: string): Promise<readonly VastgelegdFeit[]>;
  voegFeitToe(vastlegging: Vastlegging, feit: Inkomensfeit): Promise<void>;
  /** Per volgnummer van het feit met de eigen bijdrage wat er in het besluit van de Raad stond. */
  raadsbesluiten(aanvraag: string): Promise<ReadonlyMap<number, Raadsbesluit>>;
  /** Hoort bij het feit met dit volgnummer, dat er al staat. */
  voegRaadsbesluitToe(aanvraag: string, volgnummer: number, besluit: Raadsbesluit): Promise<void>;
  /** De melding die nu geldt, met haar volgnummer. */
  melding(aanvraag: string): Promise<(EerdereMelding & { readonly volgnummer: number }) | undefined>;
  voegMeldingToe(vastgelegd: Vastgelegd, volgnummer: number, melding: EerdereMelding): Promise<void>;
  laatsteBeoordeling(aanvraag: string): Promise<Beoordelingsversie | undefined>;
  voegBeoordelingToe(vastgelegd: Vastgelegd, versie: number, beoordeling: Beoordeling): Promise<void>;
  laatsteBerekening(aanvraag: string): Promise<BewaardeBerekening | undefined>;
  voegBerekeningToe(vastgelegd: Vastgelegd, berekening: NieuweBerekening): Promise<void>;
  /** Elke periode waarvoor de draagkracht van deze inwoner is vastgesteld, met wat besluiten ervan verbruikten. */
  draagkrachtperioden(personen: readonly string[]): Promise<readonly PeriodeVanPersonen[]>;
  /** Hoort bij een besluit dat er al staat. */
  voegDraagkrachtverbruikToe(verbruik: Vastgelegd & NieuwDraagkrachtverbruik): Promise<void>;
  /** Namens wie de gemeente over bijstand besluit. */
  ondertekening(): Promise<Ondertekening>;
  /** Wat de gemeente over haar signaalgrenzen vastlegde (R-077 van wmo-melding), voor de termijnstatus. */
  signaalgrenzen(): Promise<Signaalgrensrij[]>;
  besluitstukken(aanvraag: string, volgnummer: number): Promise<Besluitstukken>;
  voegBesluitconceptToe(concept: Vastgelegd & Besluitconcept): Promise<void>;
  /** Hoort bij een versie die er al staat. */
  voegInkomensaanbiedingToe(aanbieding: Vastgelegd & Inkomensaanbieding): Promise<void>;
  /** Elk vastgesteld besluit bij deze aanvraag, op volgorde. */
  vastgesteldeBesluiten(aanvraag: string): Promise<readonly BesluitInDeReeks[]>;
  /** De aanvragen met een besluit dat ooit is aangeboden en nog niet is vastgesteld. */
  aanvragenMetAanbieding(): Promise<readonly AanvraagMetToewijzing[]>;
  /** Welke van deze aanvragen een besluit hebben dat ooit is aangeboden, vastgesteld of niet. */
  ooitAangeboden(aanvragen: readonly string[]): Promise<ReadonlySet<string>>;
  /** De momenten van deze aanvragen (R-085); in één keer voor een hele lijst. Elke aanvraag die bestaat, staat erin. */
  stapmomenten(aanvragen: readonly string[]): Promise<ReadonlyMap<string, Stapmomenten>>;
  /** Voor de terugblik (R-085): zonder nummer, want die wijst nooit een aanvraag aan. */
  afgerondeAanvragen(teams: readonly string[], vanaf: Kalenderdatum): Promise<AfgerondeAanvragen>;
  /** Het laatste feit waar het eerste besluit op rust, of undefined als er nog geen besluit is. Alles daarna is van na het besluit (R-070). */
  feitBijBesluit(aanvraag: string): Promise<number | undefined>;
  /** Per feit wat de consulent ermee deed (R-070). */
  afhandelingen(aanvraag: string): Promise<ReadonlyMap<number, Afhandeling>>;
  /** Hoogstens één keer per feit. */
  voegAfhandelingToe(vastgelegd: Vastgelegd, feit: number, toelichting: string): Promise<void>;
  /** Een nummer dat deze gemeente nog nooit in een kenmerk gebruikte, ook niet na een herstel (ADR-0047). */
  volgendKenmerknummer(): Promise<number>;
  voegInkomensbesluitToe(besluit: Vastgelegd & NieuwInkomensbesluit): Promise<void>;
  /** Hoogstens één keer per besluit. */
  voegBekendmakingToe(bekendmaking: Vastgelegd & NieuweBekendmaking): Promise<void>;
  voegVerzendverbeteringToe(verbetering: Vastgelegd & NieuweVerzendverbetering): Promise<void>;
  voegInkomensterugsturingToe(terugsturing: Vastgelegd & Inkomensterugsturing): Promise<void>;
  /** Hoogstens één keer per aanvraag. */
  voegAanvulverzoekToe(aanvraag: string, actor: string, verzoek: Aanvulverzoek): Promise<void>;
  /** Een gevraagd stuk dat niet via het portaal kwam. */
  voegOntvangstToe(vastgelegd: Vastgelegd, stuk: Pick<OntvangenStuk, 'soort' | 'ontvangenOp'>): Promise<void>;
  voegBerichtToe(bericht: NieuwInkomensbericht): Promise<void>;
  parameters(): Promise<readonly Parameterrij[]>;
  /** Op volgorde van toevoegen. */
  documenten(aanvraag: string): Promise<readonly Inkomensdocument[]>;
  voegDocumentToe(document: Inkomensdocument): Promise<void>;
  /** De stukken van na het eerste besluit, op volgorde van toevoegen; leeg zonder besluit. */
  nakomendeStukken(aanvraag: string): Promise<readonly NakomendStuk[]>;
  /** Hoogstens één keer per stuk. */
  voegStukafhandelingToe(vastgelegd: Vastgelegd, stuk: string, afhandeling: Stukafhandeling): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Inkomenswerktransacties {
  /** Alles of niets. Een lock die te lang wacht, wordt `MeldingBezet` (ADR-0033). */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Inkomenswerkopslag) => Promise<T>): Promise<T>;
}
