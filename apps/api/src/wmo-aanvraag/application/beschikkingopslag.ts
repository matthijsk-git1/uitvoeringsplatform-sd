import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import type { Rol } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type { Voorziening } from '../domain/aanvraag.js';
import type { Bekendmakingskanaal, Beschikkingtekst } from '../domain/beschikking.js';
import type { Besluitinrichting, Conceptinhoud, Toetsinstelling, Toetsuitkomst } from '../domain/conceptbeschikking.js';
import type { BerichtVanToewijzing } from '../domain/opnieuw-versturen.js';
import type { Intrekking } from '../../intrekking/domain/intrekking.js';
import type { Aanbod } from '../../berichtenverkeer/domain/aanbod.js';
import type { ProductVanGemeente, Toewijzing } from '../domain/toewijzing.js';
import type { Berichtstand } from '../../berichtenverkeer/domain/verzending.js';
import type { Reactie, Reactieverzoek } from '../../afwijzen/domain/reactieverzoek.js';
import type { Aanvulling, Aanvulverzoek, Ontvangst } from '../../afwijzen/domain/aanvulling.js';
import type { Uitkomst } from '../../afwijzen/domain/gronden.js';
import type { Uitstel, Uitstelperiode } from '../../afwijzen/domain/uitstel.js';
import type { Aanvraagopslag, OpgeslagenAanvraag } from './aanvraagopslag.js';

// Poort voor de conceptbeschikking, de toets en de beschikking (R-028, R-029, R-030; ADR-0037, optie 2A): vijf tabellen waar alleen aan
// wordt toegevoegd, en de stand wordt afgeleid. De sleutel van een conceptbeschikking is de aanvraag met het
// volgnummer van de versie. Wie schrijft, neemt eerst de lock op de melding (ADR-0033).

/** De instelling van de gemeente (R-029, R-030); alleen de beheerrol schrijft haar. */
export interface Instelling {
  readonly toets: Toetsinstelling;
  readonly functie: string | null;
  readonly mandaatbesluit: string | null;
  /** De afzender in een bericht aan de aanbieder, vier cijfers (R-031); synthetisch. */
  readonly gemeentecode: string | null;
  /** Mag wie het verslag of het concept schreef, de beschikking vaststellen (R-030)? Alleen als de gemeente dat uitdrukkelijk toestaat. */
  readonly voorbereiderMagVaststellen: boolean;
}

/**
 * Eén bericht voor de uitgaande wachtrij (R-031; ADR-0038, optie 2A en 3A). De inhoud is de XML als momentopname, met
 * persoonsgegevens: nooit loggen. De app-rol schrijft haar en leest haar niet terug.
 */
export interface NieuwUitgaandBericht {
  readonly id: string;
  readonly toewijzing: string;
  readonly soort: 'WMO301';
  readonly identificatie: string;
  /** De dag van `gemaaktOp` in Nederlandse tijd. */
  readonly dagtekening: Kalenderdatum;
  readonly aanleiding: 'bekendmaking' | 'opnieuw versturen';
  readonly inhoud: string;
  /** ISO-tijdstip. */
  readonly gemaaktOp: string;
}

/** Eén opgeslagen versie van het concept; de laatste telt. */
export interface Conceptversie extends Conceptinhoud {
  readonly volgnummer: number;
  /** Intern ID van de consulent. */
  readonly opgeslagenDoor: string;
  /** ISO-tijdstip. */
  readonly opgeslagenOp: string;
}

export interface Aanbieding {
  readonly volgnummer: number;
  /**
   * De versie van het verslag waarop is aangeboden (R-028); `ZONDER_VERSLAG` als er geen verstrekt verslag was. Null
   * alleen bij een aanbieding van vóór migratie 0054.
   */
  readonly verslagversie: number | null;
  /** De toets en de ondertekening die toen golden; null alleen bij een aanbieding van vóór migratie 0066. */
  readonly inrichting: Besluitinrichting | null;
  /** De aanbieder en het product die toen golden; null bij een afwijzing (R-088) en bij een aanbieding van vóór migratie 0118. */
  readonly aanbod: Aanbod | null;
  readonly door: string;
  readonly op: string;
}

export interface Toets {
  readonly volgnummer: number;
  readonly uitkomst: Toetsuitkomst;
  /** Alleen bij teruggestuurd. */
  readonly reden: string | null;
  readonly door: string;
  readonly op: string;
}

/** De beschikking zoals ze is vastgesteld (R-030); ze verandert daarna nooit. */
export interface VastgesteldeBeschikking {
  /** De versie van het concept die is vastgesteld. */
  readonly volgnummer: number;
  readonly inhoud: Beschikkingtekst;
  readonly sjabloonversie: string;
  /** De instelling van de toets die gold (dreigingsmodel `besluit.md` BS-T6). */
  readonly toets: Toetsinstelling;
  readonly kanaal: Bekendmakingskanaal;
  /** De dag van `vastgesteldOp` in Nederlandse tijd. */
  readonly dagtekening: Kalenderdatum;
  /** ISO-tijdstip. */
  readonly vastgesteldOp: string;
  /** Via het portaal gelijk aan `vastgesteldOp`; per post null: dan maakt een verzending haar bekend. */
  readonly bekendgemaaktOp: string | null;
  /** Intern ID van de besluitvormer; staat niet in de beschikking zelf (besluit 6). */
  readonly vastgesteldDoor: string;
  /** Welke versie van het programma de beschikking maakte, en de rol waarin hij besloot (AUD-073); geen van beide staat in de tekst. */
  readonly programmaversie: string;
  readonly rol: Rol;
}

/** Wat er over een vastgestelde beschikking te zeggen is zonder haar tekst. */
export interface Vaststelling {
  readonly dagtekening: Kalenderdatum;
  readonly kanaal: Bekendmakingskanaal;
  /** De dag van bekendmaken: via het portaal de dagtekening, per post de dag van verzending; null tot die er is. */
  readonly bekendgemaaktOp: Kalenderdatum | null;
}

/** De dag waarop de brief op de post ging, en wie dat wanneer vastlegde. */
export interface Verzending {
  readonly verzondenOp: Kalenderdatum;
  /** Intern ID van de consulent. */
  readonly door: string;
  /** ISO-tijdstip. */
  readonly op: string;
}

/** Dat de cliënt de aanvraag introk (R-048), en wie dat wanneer vastlegde. */
export interface VastgelegdeIntrekking extends Intrekking {
  /** Intern ID van de consulent. */
  readonly door: string;
  /** ISO-tijdstip. */
  readonly op: string;
}

export interface Vastlegging {
  /** Intern ID van de consulent. */
  readonly door: string;
  /** ISO-tijdstip. */
  readonly op: string;
}

/** Dat de gemeente de cliënt om een reactie vroeg (R-089), hoe die vraag hem bereikte, en wat hij antwoordde. */
export interface VastgelegdReactieverzoek extends Reactieverzoek, Vastlegging {
  readonly volgnummer: number;
  readonly kanaal: Bekendmakingskanaal;
  /** Null zolang er geen reactie is vastgelegd. */
  readonly reactie: (Reactie & Vastlegging) | null;
}

/** Uitstel waarmee de cliënt schriftelijk instemde (R-089). */
export interface VastgelegdUitstel extends Uitstel, Vastlegging {
  readonly volgnummer: number;
}

/** Dat de gemeente om een aanvulling vroeg (R-090), hoe die vraag de cliënt bereikte, en wat er binnenkwam. */
export interface VastgelegdeAanvulling extends Aanvulling {
  readonly verzoek: Aanvulverzoek & Vastlegging & { readonly kanaal: Bekendmakingskanaal };
  readonly ontvangen: readonly (Ontvangst & Vastlegging)[];
}

/** Een aanvraag waarvan de laatste versie van het concept is aangeboden en die nog niet is vastgesteld of ingetrokken. */
export interface AangebodenAanvraag {
  readonly aanvraag: string;
  readonly melding: string;
  readonly voorziening: string;
  readonly aanvraagdatum: Kalenderdatum;
  /** Uitstel waarmee de cliënt instemde (R-089), voor de uiterste datum. */
  readonly uitstel: readonly Uitstelperiode[];
  /** De vraag om aanvulling (R-090); undefined als die er niet is. */
  readonly aanvulling: VastgelegdeAanvulling | undefined;
  /** Wat het aangeboden besluit is. */
  readonly besluit: Uitkomst;
  /** ISO-tijdstip van het aanbieden. */
  readonly aangebodenOp: string;
  /** De uitkomst van de toets op die aanbieding, of null. */
  readonly uitkomst: Toetsuitkomst | null;
  /** De versie van het verslag waarop is aangeboden, zoals in `Aanbieding`. */
  readonly verslagversie: number | null;
  /** Zoals in `Aanbieding`. */
  readonly inrichting: Besluitinrichting | null;
  /** Zoals in `Aanbieding`. */
  readonly aanbod: Aanbod | null;
  /** De aanbieder en het product die gelden als de hulp ingaat, zoals de gemeente het nu heeft vastgelegd, of null (R-075 van wmo-melding). */
  readonly huidigAanbod: Aanbod | null;
  readonly ingangsdatum: Kalenderdatum | null;
  /** De laatste dag waarop deze voorziening nog kan ingaan, of null. */
  readonly laatsteDag: Kalenderdatum | null;
}

/** Een nieuwe aanbieding weet altijd op welke versie van het verslag en welke inrichting zij rust, en bij een toekenning op welk aanbod. */
export type NieuweAanbieding = Aanbieding & {
  readonly verslagversie: number;
  readonly inrichting: Besluitinrichting;
};

/** Het product bij een voorziening voor hulp die op een dag ingaat, zoals de gemeente het nu heeft vastgelegd (R-075 van wmo-melding). */
export interface IngesteldProduct extends ProductVanGemeente {
  /** Niet null: het product gaat pas op deze dag in, en op de gevraagde dag geldt er nog niets. */
  readonly eersteDag: Kalenderdatum | null;
  /** De laatste dag waarop de hulp nog kan ingaan, van het product of de aanbieder; null zonder einde (AUD-071). */
  readonly laatsteDag: Kalenderdatum | null;
}

/** Eén bericht van een toewijzing zoals de consulent het ziet (R-032, R-033): geen inhoud, geen kenmerk. */
export interface BerichtInOverzicht {
  readonly aanleiding: 'bekendmaking' | 'opnieuw versturen';
  /** ISO-tijdstip. */
  readonly gemaaktOp: string;
  readonly stand: Berichtstand;
  /** Bij `afgekeurd`: de retourcodes van de keten. */
  readonly retourcodes: readonly string[];
  /** ISO-tijdstip van de laatste poging waarvan niet vaststaat of het bericht aankwam (R-033, AUD-044), of null. */
  readonly uitkomstOnbekendOp: string | null;
}

export interface Besluitverloop {
  readonly aanvraag: string;
  readonly aanvraagdatum: Kalenderdatum;
  readonly aanbiedingen: readonly {
    readonly op: string;
    readonly toets: { readonly op: string; readonly uitkomst: Toetsuitkomst } | null;
  }[];
  readonly vaststelling: Vaststelling | null;
  readonly intrekking: Intrekking | null;
}

export interface Beschikkingopslag extends Aanvraagopslag {
  /** Alleen de sleutel voor de audit, procesdatums en toetsuitkomsten. */
  besluitverloop(melding: string): Promise<Besluitverloop | undefined>;
  aanvraag(id: string): Promise<OpgeslagenAanvraag | undefined>;
  /** De lijst met voorzieningen van de gemeente (PL3), op naam. */
  voorzieningen(): Promise<Voorziening[]>;
  /** Wat de gemeente over haar signaalgrenzen vastlegde (R-077 van wmo-melding), voor de kop van de zaak. */
  signaalgrenzen(): Promise<Signaalgrensrij[]>;
  /** Undefined als de gemeente niet is ingesteld; dan kan er niets worden aangeboden of getoetst. */
  instelling(): Promise<Instelling | undefined>;
  /** Alle versies van het concept bij de aanvraag, de oudste eerst. */
  conceptversies(aanvraag: string): Promise<Conceptversie[]>;
  aanbiedingen(aanvraag: string): Promise<Aanbieding[]>;
  toetsen(aanvraag: string): Promise<Toets[]>;
  /** Undefined zolang er niet is vastgesteld; zonder de tekst. */
  vaststelling(aanvraag: string): Promise<Vaststelling | undefined>;
  /** Undefined zolang de aanvraag niet is ingetrokken (R-048). */
  intrekking(aanvraag: string): Promise<VastgelegdeIntrekking | undefined>;
  /** De vragen om een reactie bij de aanvraag, de oudste eerst (R-089). */
  reactieverzoeken(aanvraag: string): Promise<VastgelegdReactieverzoek[]>;
  /** Het uitstel waarmee de cliënt instemde, het oudste eerst (R-089). */
  uitstel(aanvraag: string): Promise<VastgelegdUitstel[]>;
  /** De vraag om aanvulling met wat er binnenkwam (R-090); undefined als die er niet is. */
  aanvulling(aanvraag: string): Promise<VastgelegdeAanvulling | undefined>;
  /** De vastgestelde tekst, met persoonsgegevens: nooit loggen. */
  vastgesteldeTekst(aanvraag: string): Promise<Beschikkingtekst | undefined>;
  /** Naam en geboortedatum: voor op de brief, en voor de consulent van de zaak (R-052 van wmo-melding). */
  wieIs(persoon: string): Promise<PersoonInHetKort | null>;
  /** Voor de lijst Besluiten (PL6): in één query, zonder inhoud. */
  aangebodenAanvragen(): Promise<AangebodenAanvraag[]>;
  voegConceptversieToe(melding: string, aanvraag: string, versie: Conceptversie): Promise<void>;
  voegAanbiedingToe(melding: string, aanvraag: string, aanbieding: NieuweAanbieding): Promise<void>;
  voegToetsToe(melding: string, aanvraag: string, toets: Toets): Promise<void>;
  /** Eén beschikking per aanvraag (primaire sleutel). */
  voegBeschikkingToe(melding: string, aanvraag: string, beschikking: VastgesteldeBeschikking): Promise<void>;
  /** Eén verzending per beschikking (primaire sleutel). */
  voegVerzendingToe(melding: string, aanvraag: string, verzending: Verzending): Promise<void>;
  /** Eén intrekking per aanvraag (primaire sleutel). */
  voegIntrekkingToe(melding: string, aanvraag: string, intrekking: VastgelegdeIntrekking): Promise<void>;
  voegReactieverzoekToe(
    melding: string,
    aanvraag: string,
    verzoek: Omit<VastgelegdReactieverzoek, 'reactie'>,
  ): Promise<void>;
  /** Hoogstens één reactie per vraag (primaire sleutel). */
  voegReactieToe(
    melding: string,
    aanvraag: string,
    volgnummer: number,
    reactie: Reactie & { readonly door: string; readonly op: string },
  ): Promise<void>;
  voegUitstelToe(melding: string, aanvraag: string, uitstel: VastgelegdUitstel): Promise<void>;
  /** Eén vraag per aanvraag (primaire sleutel). */
  voegAanvulverzoekToe(melding: string, aanvraag: string, verzoek: VastgelegdeAanvulling['verzoek']): Promise<void>;
  /** Elk stuk hoogstens één keer (primaire sleutel). */
  voegOntvangstToe(melding: string, aanvraag: string, ontvangst: Ontvangst & Vastlegging): Promise<void>;
  /** Het product en de aanbieder bij een voorziening (K8), voor hulp die op deze dag ingaat; null is vandaag. Undefined zonder product. */
  productBij(voorziening: string, ingangsdatum: Kalenderdatum | null): Promise<IngesteldProduct | undefined>;
  /** Het BSN van de persoon, of undefined als hij er geen heeft. Alleen voor de bevraging van de BRP: nooit loggen. */
  bsnVan(persoon: string): Promise<string | undefined>;
  /** Het volgende toewijzingsnummer van de gemeente (TR332): elk nummer wordt één keer uitgegeven. */
  volgendToewijzingsnummer(): Promise<number>;
  /** De volgende berichtidentificatie van de gemeente: elke identificatie wordt één keer uitgegeven. */
  volgendeBerichtidentificatie(): Promise<string>;
  /** Eén toewijzing per beschikking (unieke sleutel). */
  voegToewijzingToe(toewijzing: Toewijzing): Promise<void>;
  voegUitgaandBerichtToe(melding: string, bericht: NieuwUitgaandBericht): Promise<void>;
  /** De toewijzing bij de melding (hoogstens één: één aanvraag per melding), of undefined. */
  toewijzingBij(melding: string): Promise<Toewijzing | undefined>;
  /** De synthetische AGB-code van een aanbieder, of undefined. */
  agbCodeVan(aanbieder: string): Promise<string | undefined>;
  /** Alle berichten van een toewijzing, het oudste eerst, met de uitkomst van het retourbericht; zonder inhoud. */
  berichtenVan(toewijzing: string): Promise<BerichtVanToewijzing[]>;
  /** De naam van een aanbieder (een organisatie), of undefined. */
  naamVanAanbieder(aanbieder: string): Promise<string | undefined>;
  /** Hoe de berichten van een toewijzing ervoor staan, het oudste eerst; zonder inhoud en zonder identificatie. */
  berichtstandenVan(toewijzing: string): Promise<BerichtInOverzicht[]>;
}

export interface Beschikkingtransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Beschikkingopslag) => Promise<T>): Promise<T>;
}
