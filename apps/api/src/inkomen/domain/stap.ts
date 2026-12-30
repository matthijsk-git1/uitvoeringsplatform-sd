import { type Begin, laatsteDag } from '../../doorlooptijd/domain/stap.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Besluitstand } from './inkomensbesluit.js';
import type { WachtOp } from './wacht-op.js';

// R-085 Waar een aanvraag bijzondere bijstand ligt en hoelang (docs/context/inkomen/regels.md; ADR-0053). Eigen productregel [P], geen wettelijke eis,
// zoals R-083 van wmo-melding. Afgeleid uit wat er al is vastgelegd en nergens opgeslagen (ADR-0029). Het gaat over de stap, nooit over een medewerker.

/** Op volgorde van het werk. `taak`: iets voor de consulent na het besluit (R-069, R-070). */
export const INKOMENSSTAPPEN = [
  'toewijzen',
  'taak',
  'voorbereiden',
  'stukken',
  'vaststellen',
  'versturen',
  'betalen',
] as const;
export type Inkomensstap = (typeof INKOMENSSTAPPEN)[number];

export const WACHT_OP_PER_STAP = {
  toewijzen: 'teamleider',
  taak: 'consulent',
  voorbereiden: 'consulent',
  stukken: 'inwoner',
  vaststellen: 'besluitvormer',
  versturen: 'consulent',
  betalen: 'uitkeringsadministrateur',
} as const satisfies Record<Inkomensstap, WachtOp>;

/** Wat er na de bekendmaking nog loopt; telkens de dag waarop het begon, of null. */
export interface NaBesluit {
  /** Een later besluit dat nog op de post moet (R-068). */
  readonly teVersturenSinds: Kalenderdatum | null;
  /** De oudste taak van de consulent (R-069, R-070), zonder het beoordelen van een terugvordering. */
  readonly openTaakSinds: Kalenderdatum | null;
  /** Een besluit over terugvorderen dat nu wacht op vaststellen. */
  readonly aangebodenOp: Kalenderdatum | null;
  /** De betaling is nog niet klaar: vanaf de bekendmaking, of vanaf de vervangende opdracht. */
  readonly betalingSinds: Kalenderdatum | null;
  readonly terugvorderingSinds: Kalenderdatum | null;
}

export interface Stapgegevens {
  /** Heeft de aanvraag nu een consulent? Of hij haar al oppakte, doet er niet toe. */
  readonly toegewezen: boolean;
  readonly ontvangenOp: Kalenderdatum;
  readonly eersteConsulentOp: Kalenderdatum | null;
  /** De dag van de vraag om stukken, zolang de termijn daarvoor stilstaat (R-063). */
  readonly stukkenGevraagdOp: Kalenderdatum | null;
  /** De dag waarop de termijn weer ging lopen: alles was er, of de inwoner was te laat. */
  readonly stilstandTot: Kalenderdatum | null;
  /** Het besluit op de aanvraag. */
  readonly besluit: Besluitstand;
  /** De laatste aanbieding van dat besluit, ook als die niet meer geldt. */
  readonly aangebodenOp: Kalenderdatum | null;
  readonly teruggestuurdOp: Kalenderdatum | null;
  readonly vastgesteldOp: Kalenderdatum | null;
  /** Null zolang het besluit niet bekend is. */
  readonly na: NaBesluit | null;
}

function naBesluit(na: NaBesluit): Begin<Inkomensstap> | null {
  // Dezelfde volgorde als bij wie er aan zet is (R-072).
  if (na.teVersturenSinds !== null) return { stap: 'versturen', sinds: na.teVersturenSinds };
  if (na.openTaakSinds !== null) return { stap: 'taak', sinds: na.openTaakSinds };
  if (na.aangebodenOp !== null) return { stap: 'vaststellen', sinds: na.aangebodenOp };
  if (na.betalingSinds !== null) return { stap: 'betalen', sinds: na.betalingSinds };
  return na.terugvorderingSinds === null ? null : { stap: 'taak', sinds: na.terugvorderingSinds };
}

/** Waar de aanvraag nu ligt en sinds wanneer, of null als er niets meer te doen is dan het dossier sluiten. */
export function ligtIn(zaak: Stapgegevens): Begin<Inkomensstap> | null {
  if (!zaak.toegewezen) return { stap: 'toewijzen', sinds: zaak.ontvangenOp };
  const { eersteConsulentOp, aangebodenOp, teruggestuurdOp, stilstandTot } = zaak;
  const aangeboden = laatsteDag(eersteConsulentOp ?? zaak.ontvangenOp, aangebodenOp);
  switch (zaak.besluit) {
    case 'bekendgemaakt':
      return zaak.na && naBesluit(zaak.na);
    case 'vastgesteld, nog te versturen':
      return { stap: 'versturen', sinds: zaak.vastgesteldOp ?? aangeboden };
    case 'wacht op vaststellen':
      return { stap: 'vaststellen', sinds: aangeboden };
    default:
      if (zaak.stukkenGevraagdOp !== null) return { stap: 'stukken', sinds: zaak.stukkenGevraagdOp };
      // Na de stukken of na terugsturen begint het voorbereiden opnieuw: het wachten daarvoor was niet aan de consulent.
      return { stap: 'voorbereiden', sinds: laatsteDag(aangeboden, teruggestuurdOp, stilstandTot) };
  }
}
