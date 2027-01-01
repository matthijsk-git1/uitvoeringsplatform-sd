import type { Uitstelperiode } from '../../afwijzen/domain/uitstel.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { InzendingBestaatAl } from '../../inzending/inzending.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Voorkeuropslag } from '../../kennisgeving/application/eerste-voorkeur.js';
import { BsnBestaatAl, type Personenopslag } from '../../personen/application/personenopslag.js';
import type { Koppelgrond } from '../../personen/domain/koppelen.js';
import type { Auditspoor } from '../../raadplegingen/domain/raadpleging.js';
import type { Jeugdaanvulling } from '../domain/aanvulvraag.js';
import type { Bevoegdheidsuitkomst, Bronantwoord } from '../domain/bevoegdheid.js';
import type { GetoetsteGemeentehandeling } from '../domain/taken.js';
import type { JeugdvoorzieningId } from '../domain/voorziening.js';
import type { Jeugdbericht } from './jeugdbericht.js';
import type { Jeugddocument } from './jeugddocument.js';

// Poort naar de tabellen van Jeugd in de database van één gemeente (R-037 en R-039; ADR-0042, optie 1A). Alleen lezen en
// toevoegen. De personen komen via hun eigen poort, in dezelfde transactie.

export interface NieuweJeugdaanvraag {
  readonly id: string;
  readonly team: string;
  /** ISO-tijdstip. */
  readonly ontvangenOp: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly voorziening: JeugdvoorzieningId;
  readonly hulpvraag: string;
  /** Wanneer de aanvrager instemde met berichten via het portaal, bij het aanvragen of later; anders null. */
  readonly instemmingPortaalOp: string | null;
  /** De sleutel van de inzending uit het portaal (ADR-0046); zonder sleutel leeg. */
  readonly inzending?: string | undefined;
}

/** Wat er al binnen is met dezelfde sleutel: genoeg om te zien of het hetzelfde verzoek van dezelfde ouder is (ADR-0046). */
export interface EerdereJeugdinzending {
  readonly id: string;
  readonly zaaknummer: string;
  readonly aanvrager: string;
  readonly jeugdige: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly voorziening: string;
  readonly hulpvraag: string;
  /** Stemde de ouder bij het aanvragen in? Later alsnog instemmen telt hier niet. */
  readonly instemmingPortaal: boolean;
  /** Het e-mailadres dat bij deze aanvraag is vastgelegd (R-021 van wmo-melding), of undefined. */
  readonly emailadres: string | undefined;
}

export interface Jeugdaanvraag extends Omit<NieuweJeugdaanvraag, 'inzending'> {
  /** Van de database, uit dezelfde reeks als de Wmo (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** De interne ID's van het kind en van de ouder die aanvroeg. */
  readonly jeugdige: string;
  readonly aanvrager: string;
  /** Uitstel waarmee de aanvrager instemde, het oudste eerst (R-094): de uiterste beslisdatum telt het mee. */
  readonly uitstel: readonly Uitstelperiode[];
  /** De laatste vraag om aanvulling (R-094), of null. Of ze geldt, zegt `geldendeAanvulling`. */
  readonly aanvulling: Jeugdaanvulling | null;
}

export interface NieuweJeugdbetrokkenheid {
  readonly aanvraag: string;
  readonly rol: 'jeugdige' | 'aanvrager';
  readonly persoon: string;
  readonly grond: Koppelgrond;
  readonly koppelherkomst: string;
}

/** De ouder stemt na het aanvragen alsnog in met berichten via het portaal, voor deze aanvraag (R-037). */
export interface LatereInstemming {
  readonly aanvraag: string;
  readonly ouder: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Waarvoor de bevoegdheid getoetst werd. */
export type GetoetsteHandeling =
  'kinderen tonen' | 'aanvragen' | 'raadplegen' | 'instemmen' | 'verzenden' | GetoetsteGemeentehandeling;

/** De uitkomst van één toets (R-039). Bewijs van toen, nooit toegang voor nu. */
export interface Bevoegdheidsvaststelling {
  readonly id: string;
  readonly ouder: string;
  readonly jeugdige: string;
  readonly aanvraag: string | null;
  readonly handeling: GetoetsteHandeling;
  /** Welke bron het zei (dreigingsmodel `jeugd.md` JG-R2). */
  readonly bron: string;
  readonly antwoord: Bronantwoord;
  /** Zei de bron erbij dat het gezag in onderzoek is? */
  readonly inOnderzoek: boolean;
  readonly uitkomst: Bevoegdheidsuitkomst;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Een besluit dat per post is bekendgemaakt (R-043): alleen de dagen, niet wat erin staat. */
export interface BesluitPerPostVerzonden {
  /** JJJJ-MM-DD */
  readonly dagtekening: string;
  /** JJJJ-MM-DD */
  readonly verzondenOp: string;
}

/** De intrekking van een aanvraag (R-049), voor de ouder: alleen de dag. */
export interface IngetrokkenAanvraag {
  /** JJJJ-MM-DD */
  readonly ingetrokkenOp: string;
}

/** Zonder reden: waarom een zaak dicht is, staat alleen in het bericht of de brief aan de ouder. */
export interface Jeugdeinde {
  readonly soort: 'doorgestuurd' | 'gesloten';
  /** ISO-tijdstip. */
  readonly op: string;
}

/** Een auditregel bij een aanvraag, voor "Wie zag mijn gegevens" (R-024 van wmo-melding); alleen interne ID's. */
export interface Jeugdspoor extends Pick<
  Auditspoor,
  'tijdstip' | 'actor' | 'actortype' | 'handeling' | 'doel' | 'objecttype'
> {
  readonly aanvraag: string;
  /** De naam van de aanbieder bij een toewijzing of een bericht aan de aanbieder; anders null. */
  readonly aanbieder: string | null;
}

export interface Jeugdopslag extends Voorkeuropslag {
  readonly personen: Personenopslag;
  /** Het Jeugdteam waar een aanvraag terechtkomt, of undefined als de gemeente er geen heeft ingesteld. */
  jeugdteam(): Promise<string | undefined>;
  /** Geeft het zaaknummer dat de database de aanvraag gaf (R-051 van wmo-melding). */
  voegAanvraagToe(aanvraag: NieuweJeugdaanvraag): Promise<string>;
  /** De aanvraag die met deze sleutel binnenkwam, of undefined (ADR-0046). */
  aanvraagBijInzending(inzending: string): Promise<EerdereJeugdinzending | undefined>;
  voegBetrokkenheidToe(betrokkenheid: NieuweJeugdbetrokkenheid): Promise<void>;
  voegVaststellingToe(vaststelling: Bevoegdheidsvaststelling): Promise<void>;
  /** Geldt er nu een blokkade voor deze ouder en dit kind (R-039)? */
  isGeblokkeerd(ouder: string, jeugdige: string): Promise<boolean>;
  aanvraag(id: string): Promise<Jeugdaanvraag | undefined>;
  /** De aanvragen die deze persoon deed, nieuwste eerst. */
  aanvragenVan(aanvrager: string): Promise<readonly Jeugdaanvraag[]>;
  /** De documenten bij deze aanvraag, ook die niet zijn vrijgegeven; de use case laat die weg. */
  documenten(aanvraag: string): Promise<readonly Jeugddocument[]>;
  /** De berichten voor deze persoon, nieuwste eerst. */
  berichtenVan(persoon: string): Promise<readonly Jeugdbericht[]>;
  bericht(id: string): Promise<Jeugdbericht | undefined>;
  /** Undefined zolang het besluit er niet is, nog niet is verstuurd, of als bericht in het portaal staat. */
  besluitPerPost(aanvraag: string): Promise<BesluitPerPostVerzonden | undefined>;
  /** Eerst dit, dan pas toetsen en schrijven: dezelfde lock als het werk van de gemeente aan deze aanvraag. */
  vergrendelAanvraag(aanvraag: string): Promise<void>;
  /** Dezelfde lock als het vastleggen van een blokkade; altijd na die op de aanvraag. Daarna pas `isGeblokkeerd`. */
  vergrendelBlokkade(wie: { readonly ouder: string; readonly jeugdige: string }): Promise<void>;
  /** Staat het besluit al vast, ook als het nog op de post moet? */
  isVastgesteld(aanvraag: string): Promise<boolean>;
  /** Undefined zolang de aanvraag niet is ingetrokken. */
  intrekking(aanvraag: string): Promise<IngetrokkenAanvraag | undefined>;
  /** Hoe de zaak anders zonder besluit eindigde, zolang dat zo is (R-095, R-096), met het ISO-tijdstip van vastleggen; undefined zolang ze loopt. */
  einde(aanvraag: string): Promise<Jeugdeinde | undefined>;
  voegInstemmingToe(instemming: LatereInstemming): Promise<void>;
  voegBerichtToe(bericht: Jeugdbericht): Promise<void>;
  /** Elke auditregel bij deze aanvragen, in willekeurige volgorde. */
  sporenBij(aanvragen: readonly string[]): Promise<readonly Jeugdspoor[]>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Jeugdtransacties {
  /**
   * Alles of niets. Faalt met `BsnBestaatAl` als een gelijktijdige transactie dezelfde persoon aanmaakte, en met
   * `InzendingBestaatAl` als die dezelfde sleutel vastlegde.
   */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Jeugdopslag) => Promise<T>): Promise<T>;
}

/**
 * Voert het werk uit, en nog één keer als een ander tegelijk dezelfde persoon aanmaakte, ook als dat de Wmo was, of dezelfde
 * sleutel vastlegde: de tweede poging vindt die dan (RG2 van R-006; ADR-0046).
 */
export async function metNieuwePogingBijBotsing<T>(
  transacties: Jeugdtransacties,
  gemeente: GemeenteId,
  werk: (opslag: Jeugdopslag) => Promise<T>,
): Promise<T> {
  try {
    return await transacties.binnen(gemeente, werk);
  } catch (fout) {
    if (!(fout instanceof BsnBestaatAl || fout instanceof InzendingBestaatAl)) throw fout;
    return transacties.binnen(gemeente, werk);
  }
}
