import { type Begin, laatsteDag } from '../../doorlooptijd/domain/stap.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { AndereOuderUitkomst } from './andere-ouder.js';
import type { Besluitstand } from './besluit.js';
import type { AfTeSluitenTaak, Jeugdtaak, ToetsBijHandeling } from './taken.js';
import type { WachtOp } from './wacht-op.js';

// R-084 Waar een aanvraag jeugdhulp ligt en hoelang (docs/context/jeugd/regels.md; ADR-0053). Eigen productregel [P], geen wettelijke eis, zoals
// R-083 van wmo-melding. Afgeleid uit wat er al is vastgelegd en nergens opgeslagen (ADR-0029). Het gaat over de stap, nooit over een medewerker.

/** Op volgorde van het werk. `taak`: een open taak van de consulent terwijl de zaak anders op een ander zou wachten. */
export const JEUGDSTAPPEN = [
  'toewijzen',
  'taak',
  'voorbereiden',
  'stukken',
  'vaststellen',
  'versturen',
  'antwoord',
] as const;
export type Jeugdstap = (typeof JEUGDSTAPPEN)[number];

export const WACHT_OP_PER_STAP = {
  toewijzen: 'teamleider',
  taak: 'consulent',
  voorbereiden: 'consulent',
  stukken: 'inwoner',
  vaststellen: 'besluitvormer',
  versturen: 'consulent',
  antwoord: 'aanbieder',
} as const satisfies Record<Jeugdstap, WachtOp>;

export interface Stapgegevens {
  /** Is het dossier dicht (R-046)? */
  readonly gesloten: boolean;
  /** Heeft de aanvraag nu een consulent? Of hij haar al oppakte, doet er niet toe. */
  readonly toegewezen: boolean;
  readonly ontvangenOp: Kalenderdatum;
  readonly eersteConsulentOp: Kalenderdatum | null;
  /** Wanneer ze haar laatste consulent kwijtraakte, door een ander team (AUD-017). */
  readonly zonderConsulentSinds: Kalenderdatum | null;
  readonly besluit: Besluitstand;
  /** De laatste aanbieding, ook als die niet meer geldt. */
  readonly aangebodenOp: Kalenderdatum | null;
  readonly teruggestuurdOp: Kalenderdatum | null;
  readonly vastgesteldOp: Kalenderdatum | null;
  /** De dag van de vraag om aanvulling, zolang de gemeente daarop wacht (R-094). */
  readonly stukkenGevraagdOp: Kalenderdatum | null;
  /** De dag waarop dat ophield: alles was er, of de ouder was te laat. */
  readonly stilstandTot: Kalenderdatum | null;
  /** Zie `oudsteTaak`. */
  readonly openTaakSinds: Kalenderdatum | null;
  /** De dag van het laatste bericht, zolang de aanbieder nog moet antwoorden (R-044, R-045). */
  readonly wachtOpAanbiederSinds: Kalenderdatum | null;
}

/** Waar de aanvraag nu ligt en sinds wanneer, of null als er niets meer te doen is dan het dossier sluiten. */
export function ligtIn(zaak: Stapgegevens): Begin<Jeugdstap> | null {
  const taak = zaak.openTaakSinds === null ? null : ({ stap: 'taak', sinds: zaak.openTaakSinds } as const);
  if (zaak.gesloten) return taak;
  if (!zaak.toegewezen) {
    // Zonder eerdere consulent wachtte ze al die tijd op een teamleider, ook als ze van team wisselde.
    const terug = zaak.eersteConsulentOp === null ? null : zaak.zonderConsulentSinds;
    return { stap: 'toewijzen', sinds: terug ?? zaak.ontvangenOp };
  }
  const sinds = laatsteDag(zaak.eersteConsulentOp ?? zaak.ontvangenOp, zaak.aangebodenOp, zaak.teruggestuurdOp);
  switch (zaak.besluit) {
    case 'bekendgemaakt':
    case 'ingetrokken':
    case 'doorgestuurd':
    case 'gesloten':
      if (taak !== null) return taak;
      return zaak.wachtOpAanbiederSinds === null ? null : { stap: 'antwoord', sinds: zaak.wachtOpAanbiederSinds };
    case 'vastgesteld, nog te versturen':
      return { stap: 'versturen', sinds: zaak.vastgesteldOp ?? sinds };
    case 'wacht op vaststellen':
      return taak ?? { stap: 'vaststellen', sinds };
    default:
      if (zaak.stukkenGevraagdOp !== null) return taak ?? { stap: 'stukken', sinds: zaak.stukkenGevraagdOp };
      // Lag ze al bij de consulent, dan verandert een taak niets. Vervallen: wanneer is niet bekend, dus de dag van aanbieden. Na de stukken begint
      // het voorbereiden opnieuw: het wachten daarvoor was niet aan de consulent.
      return { stap: 'voorbereiden', sinds: laatsteDag(sinds, zaak.stilstandTot) };
  }
}

export interface Taakgegevens {
  /** De open taken (`./taken.ts`). */
  readonly taken: readonly Jeugdtaak[];
  /** Over de andere ouder (R-040), in volgorde van vastleggen; de tijdstippen zijn ISO, ook hieronder. */
  readonly uitkomsten: readonly { readonly uitkomst: AndereOuderUitkomst; readonly tijdstip: string }[];
  /** In volgorde van tijd. */
  readonly toetsen: readonly ToetsBijHandeling[];
  readonly afgesloten: readonly { readonly taak: AfTeSluitenTaak; readonly tijdstip: string }[];
  /** De twaalfde verjaardag, of null als de geboortedatum niet bekend is. */
  readonly twaalfOp: Kalenderdatum | null;
  readonly ontvangenOp: Kalenderdatum;
  /** Wanneer de open taak over de toewijzing ontstond (R-044). */
  readonly toewijzingstaakOp: string | null;
  /** Wanneer elk antwoord van de aanbieder kwam, oplopend. */
  readonly retouren: readonly string[];
  /** Hoeveel daarvan de consulent al zag. */
  readonly retourenGezien: number;
  readonly bekendgemaakt: boolean;
  /** Na een verwijzing (R-114): wanneer de bron het laatst zei dat het gezag niet vaststaat, en sinds wanneer er een blokkade geldt. */
  readonly gezagOnzekerOp?: string | null;
  readonly geblokkeerdSinds?: string | null;
}

/** Het eerste van de laatste aaneengesloten reeks die voldoet: daar begon wat nu nog speelt. */
function beginVanReeks<T>(rijen: readonly T[], voldoet: (rij: T) => boolean): T | undefined {
  const laatste = rijen.findLastIndex((rij) => !voldoet(rij));
  return rijen[laatste + 1];
}

/**
 * De dag waarop de oudste open taak ontstond, of null. Alleen taken die iets tegenhouden dat anders bij een ander ligt: teruggestuurd, opnieuw
 * aanbieden en versturen zijn het gewone werk van de stap zelf. Dat het kind twaalf is, houdt na het besluit niets meer op (R-046).
 */
export function oudsteTaak(zaak: Taakgegevens): Kalenderdatum | null {
  const dag = (tijdstip: string | null | undefined) => (tijdstip ? dagInNederland(tijdstip) : null);
  const begin = (taak: Jeugdtaak): Kalenderdatum | null => {
    switch (taak) {
      case 'andere ouder':
        return dag(beginVanReeks(zaak.uitkomsten, (u) => u.uitkomst !== 'geen bezwaar gebleken')?.tijdstip);
      case 'kind twaalf geworden':
        return zaak.bekendgemaakt || zaak.twaalfOp === null ? null : laatsteDag(zaak.ontvangenOp, zaak.twaalfOp);
      case 'bevoegdheid veranderd': {
        const dicht = zaak.afgesloten.filter((a) => a.taak === taak).map((a) => Date.parse(a.tijdstip));
        const erna = zaak.toetsen.filter((t) => dicht.every((op) => Date.parse(t.tijdstip) > op));
        return dag(beginVanReeks(erna, (t) => t.uitkomst === 'niet bevoegd')?.tijdstip);
      }
      case 'bekendmaking aan de andere ouder':
        return dag(zaak.toetsen.findLast((t) => t.handeling === 'vaststellen')?.tijdstip);
      case 'retourbericht na sluiten':
        return dag(zaak.retouren[zaak.retourenGezien]);
      case 'gezag vaststellen':
        return dag(zaak.gezagOnzekerOp);
      case 'blokkade bij een ouder':
        return dag(zaak.geblokkeerdSinds);
      case 'buiten het platform afhandelen':
        return zaak.ontvangenOp;
      case 'besluit teruggestuurd':
      case 'besluit opnieuw aanbieden':
      case 'besluit versturen':
        return null;
      default:
        return dag(zaak.toewijzingstaakOp);
    }
  };
  const dagen = zaak.taken.flatMap((taak) => begin(taak) ?? []);
  return dagen.reduce<Kalenderdatum | null>((a, b) => (a === null || b < a ? b : a), null);
}
