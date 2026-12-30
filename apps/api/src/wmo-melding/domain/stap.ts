import { dagenTussen, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { WachtOp } from './wacht-op.js';

// R-083 Waar een melding ligt en hoelang (docs/context/wmo-melding/regels.md; ADR-0053). Eigen productregel [P], geen wettelijke eis. Afgeleid
// uit wat er al is vastgelegd en nergens opgeslagen (ADR-0029). Het gaat over de stap, nooit over een medewerker.

/** Op volgorde van het werk. `taak`: een open taak van de consulent terwijl de zaak anders op een ander zou wachten. */
export const STAPPEN = [
  'toewijzen',
  'onderzoek',
  'aanvraag',
  'taak',
  'voorbereiden',
  'toetsen',
  'vaststellen',
  'versturen',
  'antwoord',
] as const;
export type Stap = (typeof STAPPEN)[number];

/** Op wie een zaak in deze stap wacht; hetzelfde als "Wacht op" (R-004), plus de aanbieder na het besluit. */
export const WACHT_OP_PER_STAP = {
  toewijzen: 'teamleider',
  onderzoek: 'consulent',
  aanvraag: 'inwoner',
  taak: 'consulent',
  voorbereiden: 'consulent',
  toetsen: 'toetser',
  vaststellen: 'besluitvormer',
  versturen: 'consulent',
  antwoord: 'aanbieder',
} as const satisfies Record<Stap, WachtOp | 'aanbieder'>;
export type StapWachtOp = (typeof WACHT_OP_PER_STAP)[Stap];

export interface Stapgegevens {
  readonly afgerond: boolean;
  /** Heeft de melding nu een consulent? */
  readonly toegewezen: boolean;
  readonly ontvangenOp: Kalenderdatum;
  /** Wanneer de eerste consulent haar kreeg; null als dat nooit gebeurde, of bij een melding zonder geschiedenis van toewijzen. */
  readonly eersteConsulentOp: Kalenderdatum | null;
  /** Wanneer ze haar laatste consulent kwijtraakte, bijvoorbeeld door een ander team (R-010). */
  readonly zonderConsulentSinds: Kalenderdatum | null;
  /** De dag van de laatst verstrekte versie van het verslag. */
  readonly verslagOp: Kalenderdatum | null;
  readonly aanvraagOp: Kalenderdatum | null;
  /** Bij wie een geldig aangeboden besluit ligt (R-029 van wmo-aanvraag); null als het bij de consulent ligt. */
  readonly besluitWachtOp: 'toetser' | 'besluitvormer' | null;
  /** De laatste aanbieding: de dag van de toets, of zonder toets de dag van aanbieden. */
  readonly aanbiedingOp: Kalenderdatum | null;
  /** De dag van vaststellen, zolang de brief nog weg moet. */
  readonly teVersturenSinds: Kalenderdatum | null;
  /** De dag waarop de oudste open taak ontstond. */
  readonly openTaakSinds: Kalenderdatum | null;
  /** De dag van het laatste bericht aan de aanbieder, zolang er geen antwoord op is en geen taak over is geweest. */
  readonly wachtOpAanbiederSinds: Kalenderdatum | null;
}

export interface Plek {
  readonly stap: Stap;
  /** Kalenderdagen sinds het begin van de stap. */
  readonly dagen: number;
}

/** De stap als er geen open taak zou zijn, en de dag waarop die begon. */
function zonderTaak(zaak: Stapgegevens): { stap: Stap; sinds: Kalenderdatum } {
  if (zaak.teVersturenSinds !== null) return { stap: 'versturen', sinds: zaak.teVersturenSinds };
  if (zaak.aanvraagOp !== null) {
    const wie = zaak.besluitWachtOp;
    return {
      stap: wie === 'toetser' ? 'toetsen' : wie === 'besluitvormer' ? 'vaststellen' : 'voorbereiden',
      // Teruggestuurd: vanaf de toets. Vervallen: wanneer is niet bekend, dus de dag van aanbieden (R-028 van wmo-aanvraag).
      sinds: zaak.aanbiedingOp ?? zaak.aanvraagOp,
    };
  }
  if (zaak.verslagOp !== null) return { stap: 'aanvraag', sinds: zaak.verslagOp };
  return { stap: 'onderzoek', sinds: zaak.eersteConsulentOp ?? zaak.ontvangenOp };
}

function stapSinds(zaak: Stapgegevens): { stap: Stap; sinds: Kalenderdatum } | null {
  if (zaak.afgerond && zaak.openTaakSinds === null) {
    return zaak.wachtOpAanbiederSinds === null ? null : { stap: 'antwoord', sinds: zaak.wachtOpAanbiederSinds };
  }
  if (!zaak.toegewezen) {
    // Zonder eerdere consulent wachtte ze al die tijd op een teamleider, ook als ze van team wisselde.
    const terug = zaak.eersteConsulentOp === null ? null : zaak.zonderConsulentSinds;
    return { stap: 'toewijzen', sinds: terug ?? zaak.ontvangenOp };
  }
  const gewoon = zonderTaak(zaak);
  const naarConsulent = zaak.afgerond || WACHT_OP_PER_STAP[gewoon.stap] !== 'consulent';
  return zaak.openTaakSinds !== null && naarConsulent ? { stap: 'taak', sinds: zaak.openTaakSinds } : gewoon;
}

/** Waar de zaak nu ligt, of null als er niets meer te doen is. */
export function ligtIn(zaak: Stapgegevens, peildatum: Kalenderdatum): Plek | null {
  const plek = stapSinds(zaak);
  return plek && { stap: plek.stap, dagen: Math.max(0, dagenTussen(plek.sinds, peildatum)) };
}

export interface Stapsamenvatting {
  readonly stap: Stap;
  readonly wachtOp: StapWachtOp;
  readonly aantal: number;
  /** In dagen; null als er niets ligt. */
  readonly langstWachtend: number | null;
}

/** Elke stap op volgorde, ook een lege. `toetsen` alleen als de gemeente toetst of als er nog iets in ligt. */
export function vatSamen(plekken: readonly Plek[], gemeenteToetst: boolean): Stapsamenvatting[] {
  return STAPPEN.flatMap((stap) => {
    const dagen = plekken.filter((p) => p.stap === stap).map((p) => p.dagen);
    if (stap === 'toetsen' && !gemeenteToetst && dagen.length === 0) return [];
    return [
      {
        stap,
        wachtOp: WACHT_OP_PER_STAP[stap],
        aantal: dagen.length,
        langstWachtend: dagen.length === 0 ? null : Math.max(...dagen),
      },
    ];
  });
}
