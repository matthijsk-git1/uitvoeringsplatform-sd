import type { Aanvulverzoek, Ontvangst } from '../../afwijzen/domain/aanvulling.js';
import type { Reactie, Reactieverzoek } from '../../afwijzen/domain/reactieverzoek.js';
import type { Uitstel } from '../../afwijzen/domain/uitstel.js';
import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import type { Aanbod } from '../../berichtenverkeer/domain/aanbod.js';
import type { Rol } from '../../autorisatie/domain/rol-doel.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Teamoverdrachtreden } from '../../herverdeling/domain/reden.js';
import type { Intrekking, Intrekweg } from '../../intrekking/domain/intrekking.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { OpenKennisgeving } from '../../kennisgeving/domain/kennisgeving.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type { Afronding } from '../domain/afronding.js';
import type { Verordeningsartikel } from '../domain/afwijzing.js';
import type { UitkomstOverDeAndereOuder } from '../domain/andere-ouder.js';
import type { Beoordeling } from '../domain/beoordeling.js';
import type {
  Bekendmakingskanaal,
  Besluitinhoud,
  Jeugdbesluit,
  Ondertekening,
  VastgesteldJeugdbesluit,
} from '../domain/besluit.js';
import type { Bronantwoord } from '../domain/bevoegdheid.js';
import type { Blokkade, Blokkadereden } from '../domain/blokkade.js';
import type { AfTeSluitenTaak, ToetsBijHandeling } from '../domain/taken.js';
import type { Woonplaats } from '../domain/woonplaats.js';
import type { Herverdeelreden, HuidigeToewijzing } from '../domain/toewijzen.js';
import type { Jeugdsluitreden } from '../domain/zaakeinde.js';
import type { Aanbiedertoewijzingsopslag } from './aanbiedertoewijzingsopslag.js';
import type { Jeugddocument } from './jeugddocument.js';
import type { Jeugddossieropslag } from './jeugddossieropslag.js';
import type { Jeugdzaakeindeopslag } from './jeugdzaakeinde-opslag.js';
import type { Verwijzingsopslag } from './verwijzingsopslag.js';
import type { Jeugdbericht } from './jeugdbericht.js';
import type { Bevoegdheidsvaststelling, Jeugdaanvraag } from './jeugdopslag.js';
import type { AfgerondeAanvraag } from '../domain/verloop.js';

// Poort naar de tabellen van Jeugd voor de medewerkers (R-041; ADR-0042, optie 1A). Los van die van de ouder: wat de
// portaalroutes gebruiken, kan geen werkvoorraad lezen. Alleen lezen en toevoegen.

/** Wat de bron het laatst over dit gezag zei, en of ze erbij zei dat het in onderzoek is. */
export interface LaatsteGezag {
  readonly antwoord: Bronantwoord;
  readonly inOnderzoek: boolean;
  /** ISO-tijdstip. */
  readonly op: string;
}

/** Hoe een Jeugdzaak begon (R-111): de ouder vroeg aan, of een aanbieder stuurde een verzoek na een verwijzing. */
export const JEUGDWEGEN = ['portaal', 'verwijzing'] as const;
export type Jeugdweg = (typeof JEUGDWEGEN)[number];

/** Na een verwijzing zijn er geen hulpvraag en geen aanvrager: wie het gezag heeft, zegt de bron (R-111, R-114). */
export interface Jeugdzaak extends Omit<Jeugdaanvraag, 'hulpvraag' | 'aanvrager'> {
  readonly weg: Jeugdweg;
  readonly hulpvraag: string | null;
  readonly aanvrager: string | null;
}

/** Een zaak die een ouder begon. */
export type VanEenOuder<T extends Pick<Jeugdzaak, 'weg'> = JeugdaanvraagMetToewijzing> = T &
  Pick<Jeugdaanvraag, 'hulpvraag' | 'aanvrager'> & { readonly weg: 'portaal' };

export const isVanEenOuder = <T extends Jeugdzaak>(zaak: T): zaak is VanEenOuder<T> => zaak.aanvrager !== null;

/** Een aanvraag met wie haar nu heeft; null als ze nog niet is toegewezen. */
export interface JeugdaanvraagMetToewijzing extends Jeugdzaak {
  readonly toewijzing: HuidigeToewijzing | null;
  /** Wanneer het dossier is gesloten (R-046, R-096), als ISO-tijdstip; null zolang het open is. */
  readonly geslotenOp: string | null;
  /** Waarom de zaak nu zonder besluit dicht is (R-096); dan kan ze weer open. Anders null, ook na R-046. */
  readonly geslotenZonderBesluit: Jeugdsluitreden | null;
  /** Hoeveel antwoorden van de aanbieder er bij het sluiten waren; null zolang het dossier open is. */
  readonly retourenBijSluiten: number | null;
}

export interface Retouren {
  /** Hoeveel antwoorden van de aanbieder er zijn. */
  readonly aantal: number;
  /** Hoeveel er waren toen de consulent er na het sluiten voor het laatst naar keek; 0 als dat nog niet gebeurde. */
  readonly gezien: number;
}

/** Wanneer er iets met een aanvraag gebeurde waaruit volgt in welke stap ze ligt (R-084); ISO-tijdstippen, of null als het niet gebeurde. */
export interface Stapmomenten {
  readonly eersteConsulent: string | null;
  /** Wanneer ze haar laatste consulent kwijtraakte (AUD-017); ook gevuld als ze daarna weer een consulent kreeg. */
  readonly zonderConsulentSinds: string | null;
  /** De laatste aanbieding van het besluit, ook als die niet meer geldt. */
  readonly aangeboden: string | null;
  readonly teruggestuurd: string | null;
  /** De dag van vaststellen. */
  readonly vastgesteldOp: Kalenderdatum | null;
  readonly ingetrokken: boolean;
}

/** Wat er klaar is sinds een dag: besluiten die bekend werden, en toewijzingen die de aanbieder goedkeurde (R-084). */
export interface AfgerondeAanvragen {
  readonly besluiten: readonly (AfgerondeAanvraag & { readonly team: string })[];
  readonly antwoorden: readonly {
    readonly team: string;
    readonly bekendOp: Kalenderdatum;
    readonly goedgekeurdOp: Kalenderdatum;
  }[];
}

export interface NieuweToewijzing {
  readonly aanvraag: string;
  readonly nummer: number;
  readonly consulent: string;
  /** Null als er niemand was van wie de zaak wegging. */
  readonly reden: Herverdeelreden | null;
  readonly toelichting: string | null;
  readonly actor: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** De aanvraag gaat naar een ander Jeugdteam en heeft daarna geen consulent (AUD-017). */
export interface Teamoverdracht {
  readonly aanvraag: string;
  readonly nummer: number;
  readonly vanTeam: string;
  readonly naarTeam: string;
  readonly reden: Teamoverdrachtreden;
  readonly toelichting: string | null;
  readonly actor: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** De ouder die aanvroeg en het kind: een blokkade hoort bij die twee samen. */
export interface OuderEnKind {
  readonly ouder: string;
  readonly jeugdige: string;
}

export interface UitkomstRij extends UitkomstOverDeAndereOuder {
  readonly nummer: number;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

export interface NieuweUitkomst extends UitkomstRij {
  readonly aanvraag: string;
  readonly actor: string;
}

export interface NieuweBlokkade extends OuderEnKind {
  readonly nummer: number;
  /** Null heft de blokkade op. */
  readonly reden: Blokkadereden | null;
  readonly aanvraag: string;
  readonly actor: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Een versie van de beoordeling (R-042). */
export interface Beoordelingsrij {
  readonly versie: number;
  readonly beoordeling: Beoordeling;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

export interface NieuweBeoordeling extends Beoordelingsrij {
  readonly aanvraag: string;
  readonly actor: string;
}

/** Een vastlegging van de woonplaats van het kind (R-047); de laatste telt. */
export interface Woonplaatsrij extends Woonplaats {
  readonly nummer: number;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Een versie van het conceptbesluit (R-043). */
export interface Besluitconcept {
  readonly versie: number;
  readonly inhoud: Besluitinhoud;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** De jeugdbesluitvormer stuurde een aanbieding terug (R-043). */
export interface Terugsturing {
  /** Vrije tekst over een kind: alleen voor de consulent van de zaak, nooit in de audit of een log. */
  readonly reden: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Aangeboden ter vaststelling: precies deze versie van het concept, met deze versie van de beoordeling. */
export interface Aanbieding {
  readonly concept: number;
  readonly beoordeling: number;
  /** Wie er toen ondertekende; null alleen bij een aanbieding van vóór migratie 0066. */
  readonly ondertekening: Ondertekening | null;
  /** De aanbieder uit het concept met het product van toen; null bij een afwijzing, en bij een aanbieding van vóór migratie 0118. */
  readonly aanbod: Aanbod | null;
  /** Het artikel uit de verordening waarop een afwijzing toen steunde (R-093); null als het besluit er niet op steunt. */
  readonly artikelVerordening: Verordeningsartikel;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

export interface AanbiedingMetUitkomst extends Aanbieding {
  /** Uit de aangeboden versie van het concept. */
  readonly ingangsdatum: Kalenderdatum | null;
  /** Dezelfde aanbieder met het product dat geldt als de hulp ingaat, zoals de gemeente het nu heeft vastgelegd, of null (R-075 van wmo-melding). */
  readonly huidigAanbod: Aanbod | null;
  /** De laatste dag waarop hulp van die aanbieder nog kan ingaan, zoals de gemeente het nu heeft vastgelegd; null zonder einde. */
  readonly laatsteDag: Kalenderdatum | null;
  readonly teruggestuurd: Terugsturing | null;
}

export interface NieuweTerugsturing extends Terugsturing {
  readonly aanvraag: string;
  readonly concept: number;
  readonly beoordeling: number;
  readonly actor: string;
}

export interface NieuwBesluit {
  readonly aanvraag: string;
  readonly concept: number;
  readonly actor: string;
  /** Per post zonder laatste dag voor bezwaar: die volgt uit de verzending. */
  readonly besluit: Jeugdbesluit | VastgesteldJeugdbesluit;
  readonly kanaal: Bekendmakingskanaal;
  /** ISO-tijdstip; null als het besluit per post gaat. */
  readonly bekendgemaaktOp: string | null;
  /** Welke versie van het programma het besluit maakte, en de rol waarin de medewerker besloot (AUD-073); geen van beide staat in de tekst. */
  readonly programmaversie: string;
  readonly rol: Rol;
}

/** De consulent legde vast dat de brief met het besluit op de post ging (R-043). */
export interface NieuweVerzending {
  readonly aanvraag: string;
  readonly verzondenOp: Kalenderdatum;
  readonly actor: string;
  /** ISO-tijdstip van het vastleggen. */
  readonly tijdstip: string;
}

/** Een vraag aan de ouder om te reageren (R-094). */
export interface NieuwReactieverzoek extends Reactieverzoek {
  readonly aanvraag: string;
  readonly volgnummer: number;
  readonly kanaal: Bekendmakingskanaal;
  readonly actor: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

export interface VastgelegdReactieverzoek extends Omit<NieuwReactieverzoek, 'aanvraag' | 'actor'> {
  readonly reactie: Reactie | null;
}

/** Een vraag aan de ouder om de aanvraag aan te vullen (R-094). */
export interface NieuwAanvulverzoek extends Aanvulverzoek {
  readonly aanvraag: string;
  readonly volgnummer: number;
  readonly kanaal: Bekendmakingskanaal;
  readonly actor: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Dat een gevraagd stuk binnenkwam. */
export interface NieuweOntvangst extends Ontvangst {
  readonly aanvraag: string;
  /** Van welke vraag. */
  readonly volgnummer: number;
  readonly actor: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** De consulent legde vast dat de ouder de aanvraag introk (R-049). */
export interface NieuweJeugdintrekking extends Intrekking {
  readonly aanvraag: string;
  readonly actor: string;
  /** ISO-tijdstip van het vastleggen. */
  readonly tijdstip: string;
}

export interface VastgelegdeIntrekking {
  readonly ingetrokkenOp: Kalenderdatum;
  readonly weg: Intrekweg;
  /** ISO-tijdstip van het vastleggen. */
  readonly vastgelegdOp: string;
  /** Hoe de bevestiging de ouder bereikt: `portaal` is een bericht, `post` een brief die de consulent afdrukt. */
  readonly kanaal: Bekendmakingskanaal;
}

/** Een aanbieder met een product bij een voorziening (R-043), ook als hij is gestopt. */
export interface AanbiederMetProduct {
  readonly id: string;
  readonly naam: string;
  /** Niet null: het product van deze aanbieder gaat pas op deze dag in (R-075 van wmo-melding). */
  readonly eersteDag: Kalenderdatum | null;
  /** De laatste dag waarop hulp van deze aanbieder nog kan ingaan, of null. */
  readonly laatsteDag: Kalenderdatum | null;
}

export interface Besluitstukken {
  readonly laatste: Besluitconcept | undefined;
  /** Wie een versie van de beoordeling of het concept opsloeg, of het concept aanbood: interne ID's, alleen om te toetsen (R-043). */
  readonly voorbereiders: readonly string[];
  readonly aanbiedingen: readonly AanbiedingMetUitkomst[];
  /** De vastgestelde tekst, ook als ze nog niet is bekendgemaakt. */
  readonly vastgesteld: VastgesteldJeugdbesluit | undefined;
  /** Het besluit met de laatste dag voor bezwaar; per post pas na de verzending. */
  readonly bekendmaking: Jeugdbesluit | undefined;
  /** De dag waarop het besluit op de post ging; undefined via het portaal, of als het nog niet is verstuurd. */
  readonly verzondenOp: Kalenderdatum | undefined;
  /** De intrekking van de aanvraag (R-049); dan is er geen besluit en komt er geen. */
  readonly intrekking: VastgelegdeIntrekking | undefined;
  /** Of de zaak anders zonder besluit eindigde, zolang dat zo is (R-095, R-096). */
  readonly einde: 'doorgestuurd' | 'gesloten' | null;
}

export interface Taakafsluiting {
  readonly taak: AfTeSluitenTaak;
  /** Welke taak over de toewijzing is afgesloten; null bij een andere soort taak. */
  readonly toewijzingstaak: string | null;
  /** Bij `retourbericht na sluiten`: hoeveel antwoorden van de aanbieder er toen waren; null bij een andere soort taak. */
  readonly retourenGezien: number | null;
  /** Hoe het met de hulp verder ging (AUD-028); null bij een andere soort taak, en bij wat er al stond. */
  readonly afronding: Afronding | null;
  /** Het bericht dat de consulent hiermee introk (R-044), of null. */
  readonly ingetrokkenBericht: string | null;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

export interface TeamVanJeugd {
  readonly id: string;
  readonly naam: string;
}

export interface ConsulentVanEenTeam {
  readonly team: string;
  readonly id: string;
  /** De weergavenaam, of null als de medewerker er geen heeft (ADR-0034). */
  readonly naam: string | null;
}

export interface Jeugdwerkopslag
  extends Aanbiedertoewijzingsopslag, Jeugddossieropslag, Jeugdzaakeindeopslag, Verwijzingsopslag {
  /**
   * De lock op het team, dezelfde als die van het beheer: een lidmaatschap eindigt niet terwijl iemand toewijst (ADR-0033;
   * R-023, BH8). Altijd vóór de lock op een aanvraag.
   */
  vergrendelTeam(team: string): Promise<void>;
  /** De lock op één aanvraag, vóór elke handeling die iets toevoegt (LES-0015). */
  vergrendelAanvraag(aanvraag: string): Promise<void>;
  aanvraag(id: string): Promise<JeugdaanvraagMetToewijzing | undefined>;
  /** De aanvragen die nu aan deze consulent zijn toegewezen. */
  aanvragenBij(consulent: string): Promise<readonly JeugdaanvraagMetToewijzing[]>;
  aanvragenInTeams(teams: readonly string[]): Promise<readonly JeugdaanvraagMetToewijzing[]>;
  /** Van welke van deze aanvragen het besluit is bekendgemaakt; in één keer voor een hele lijst. */
  bekendgemaakt(aanvragen: readonly string[]): Promise<ReadonlySet<string>>;
  /**
   * Welke van deze aanvragen misschien op de besluitvormer of de aanbieder wachten: er is iets aangeboden en nog geen besluit, of er is een
   * bericht voor de aanbieder zonder antwoord. In één keer voor een hele lijst; of het zo is, zegt de regel (R-041).
   */
  misschienBijEenAnder(aanvragen: readonly string[]): Promise<ReadonlySet<string>>;
  /** De momenten van deze aanvragen (R-084); in één keer voor een hele lijst. Elke aanvraag die bestaat, staat erin. */
  stapmomenten(aanvragen: readonly string[]): Promise<ReadonlyMap<string, Stapmomenten>>;
  /** Voor de terugblik (R-084): zonder nummer, want die wijst nooit een aanvraag aan. */
  afgerondeAanvragen(teams: readonly string[], vanaf: Kalenderdatum): Promise<AfgerondeAanvragen>;
  /** De antwoorden van de aanbieder bij deze aanvragen; in één keer voor een hele lijst. Zonder antwoorden staat een aanvraag er niet in. */
  retouren(aanvragen: readonly string[]): Promise<ReadonlyMap<string, Retouren>>;
  /** De berichten bij aanvragen van deze teams waarvan de kennisgeving nog niet is afgerond. */
  openKennisgevingen(teams: readonly string[]): Promise<readonly OpenKennisgeving[]>;
  /** De Jeugdteams waarvan deze medewerker jeugdteamleider is. */
  teamsGeleidDoor(medewerker: string): Promise<readonly TeamVanJeugd[]>;
  /** De jeugdconsulenten van deze teams. */
  consulentenVan(teams: readonly string[]): Promise<readonly ConsulentVanEenTeam[]>;
  wieIs(persoon: string): Promise<PersoonInHetKort | null>;
  /** De Jeugdteams met een jeugdteamleider: daar kan een aanvraag heen (AUD-017). */
  teamsMetTeamleider(): Promise<readonly TeamVanJeugd[]>;
  /** Een Jeugdteam, en of het een jeugdteamleider heeft; undefined als het er niet is of van een ander domein is. */
  jeugdteam(id: string): Promise<{ readonly id: string; readonly heeftTeamleider: boolean } | undefined>;
  /** Het nummer na de laatste rij in de geschiedenis van wie de aanvraag had; 1 als er nog geen rij is. */
  volgendNummer(aanvraag: string): Promise<number>;
  voegToewijzingToe(toewijzing: NieuweToewijzing): Promise<void>;
  /** Zet het team van de aanvraag en voegt de rij toe. */
  naarTeam(overdracht: Teamoverdracht): Promise<void>;
  voegOppakkingToe(aanvraag: string, nummer: number, tijdstip: string): Promise<void>;
  /** Het laatste antwoord van de bron over dit gezag; een keer dat ze zweeg, telt niet. */
  laatsteAntwoordOverGezag(wie: OuderEnKind): Promise<LaatsteGezag | undefined>;
  /** Elke uitkomst over de andere ouder bij deze aanvraag. */
  uitkomstenAndereOuder(aanvraag: string): Promise<readonly UitkomstRij[]>;
  voegUitkomstAndereOuderToe(uitkomst: NieuweUitkomst): Promise<void>;
  /** De lock op deze ouder en dit kind; altijd na de lock op de aanvraag. */
  vergrendelBlokkade(wie: OuderEnKind): Promise<void>;
  /** De laatste vastlegging: het nummer, en de blokkade of null als ze is opgeheven. */
  laatsteBlokkade(
    wie: OuderEnKind,
  ): Promise<{ readonly nummer: number; readonly blokkade: Blokkade | null } | undefined>;
  voegBlokkadeToe(blokkade: NieuweBlokkade): Promise<void>;
  laatsteBeoordeling(aanvraag: string): Promise<Beoordelingsrij | undefined>;
  voegBeoordelingToe(beoordeling: NieuweBeoordeling): Promise<void>;
  /** De documenten bij deze aanvraag, in volgorde van toevoegen. */
  documenten(aanvraag: string): Promise<readonly Jeugddocument[]>;
  document(id: string): Promise<Jeugddocument | undefined>;
  voegDocumentToe(document: Jeugddocument & { readonly actor: string }): Promise<void>;
  geefDocumentVrij(vrijgave: {
    readonly document: string;
    readonly actor: string;
    readonly tijdstip: string;
  }): Promise<void>;
  laatsteWoonplaats(aanvraag: string): Promise<Woonplaatsrij | undefined>;
  voegWoonplaatsToe(rij: Woonplaatsrij & { readonly aanvraag: string; readonly actor: string }): Promise<void>;
  /** De aanbieders met een product bij deze voorziening. */
  aanbiedersVoor(voorziening: string): Promise<readonly AanbiederMetProduct[]>;
  /** Namens wie de gemeente over jeugdhulp besluit, los van de Wmo (B-007 art. 10:3 en 10:10; AUD-030); null wat niet is ingesteld. */
  ondertekening(): Promise<Ondertekening>;
  /** Het artikel uit de verordening van de gemeente over eigen mogelijkheden (R-093), of null. */
  artikelVerordening(): Promise<Verordeningsartikel>;
  /** De vragen om een reactie, de oudste eerst (R-094). */
  reactieverzoeken(aanvraag: string): Promise<readonly VastgelegdReactieverzoek[]>;
  voegReactieverzoekToe(verzoek: NieuwReactieverzoek): Promise<void>;
  /** Hoogstens één per vraag. */
  voegReactieToe(
    reactie: Reactie & {
      readonly aanvraag: string;
      readonly volgnummer: number;
      readonly actor: string;
      readonly tijdstip: string;
    },
  ): Promise<void>;
  /** De laatste vraag komt met de aanvraag mee (`Jeugdaanvraag.aanvulling`). */
  voegAanvulverzoekToe(verzoek: NieuwAanvulverzoek): Promise<void>;
  /** Elk stuk hoogstens één keer per vraag. */
  voegOntvangstToe(ontvangst: NieuweOntvangst): Promise<void>;
  /** Al het uitstel bij deze aanvraag, het oudste eerst (R-094). */
  uitstel(aanvraag: string): Promise<readonly Uitstel[]>;
  voegUitstelToe(
    uitstel: Uitstel & {
      readonly aanvraag: string;
      readonly volgnummer: number;
      readonly actor: string;
      readonly tijdstip: string;
    },
  ): Promise<void>;
  /** Wat de gemeente over haar signaalgrenzen vastlegde (R-077 van wmo-melding), voor de termijnstatus. */
  signaalgrenzen(): Promise<Signaalgrensrij[]>;
  besluitstukken(aanvraag: string): Promise<Besluitstukken>;
  /** Hoogstens één per aanvraag, en alleen zolang er geen besluit is vastgesteld. */
  voegIntrekkingToe(intrekking: NieuweJeugdintrekking): Promise<void>;
  /** De aanvragen die ooit zijn aangeboden en nog geen besluit hebben. */
  aanvragenMetAanbieding(): Promise<readonly JeugdaanvraagMetToewijzing[]>;
  voegBesluitconceptToe(concept: Besluitconcept & { readonly aanvraag: string; readonly actor: string }): Promise<void>;
  /** Een nieuwe aanbieding legt altijd vast wie er dan ondertekent en welk product de aanbieder levert, of waarop een afwijzing steunt. */
  voegAanbiedingToe(
    aanbieding: Aanbieding & {
      readonly ondertekening: Ondertekening;
      readonly aanvraag: string;
      readonly actor: string;
    },
  ): Promise<void>;
  /** Hoogstens één per aanbieding. */
  voegTerugsturingToe(terugsturing: NieuweTerugsturing): Promise<void>;
  voegBesluitToe(besluit: NieuwBesluit): Promise<void>;
  /** Hoogstens één per besluit. */
  voegVerzendingToe(verzending: NieuweVerzending): Promise<void>;
  voegBerichtToe(bericht: Jeugdbericht): Promise<void>;
  voegVaststellingToe(vaststelling: Bevoegdheidsvaststelling): Promise<void>;
  /** De toetsen van het gezag bij een handeling van de gemeente, in volgorde van tijd. */
  toetsenBijHandelingen(aanvraag: string): Promise<readonly ToetsBijHandeling[]>;
  taakafsluitingen(aanvraag: string): Promise<readonly Taakafsluiting[]>;
  voegTaakafsluitingToe(
    afsluiting: Taakafsluiting & { readonly aanvraag: string; readonly actor: string },
  ): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Jeugdwerktransacties {
  /** Alles of niets. Een lock die te lang wacht, wordt `MeldingBezet` (ADR-0033). */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Jeugdwerkopslag) => Promise<T>): Promise<T>;
}
