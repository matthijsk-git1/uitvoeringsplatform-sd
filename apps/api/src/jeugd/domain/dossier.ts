import {
  type Bewaarcategorie,
  bewaringBij,
  type BewaringVanZaak,
  categorieBij,
  GEEN_CATEGORIE,
  laatsteWijziging,
  type Vastleggingsspoor,
  vroegsteDagVanVernietigen,
} from '../../archief/domain/bewaartermijn.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Toewijzingsstand } from './aanbiedertoewijzing.js';
import type { Jeugdtaak } from './taken.js';

// R-046 Het dossier sluiten en bewaren (docs/context/jeugd/regels.md).
// - Sluiten is een eigen handeling van de consulent, en kan pas als er niets meer openstaat [P].
// - Een gesloten dossier krijgt de categorie van Jeugd voor "verstrekt" (B-052, 8.1.2: twintig jaar [F]). De rekenregel is die van
//   R-034. De termijn begint nooit eerder dan de einddatum van de toekenning; zonder die datum is er geen vroegste dag [P].
// - Alles bij het dossier volgt die termijn, ook de berichten aan en van de aanbieder [P].

export const DOSSIERPUNTEN = [
  'besluit niet bekendgemaakt',
  'toewijzing onderweg',
  'mail niet verstuurd',
  'open taak',
] as const;
export type Dossierpunt = (typeof DOSSIERPUNTEN)[number];

/** Wat het sluiten nu in de weg staat; leeg als het kan. */
export function watNogOpenstaat(dossier: {
  readonly bekendgemaakt: boolean;
  /** Null zonder toewijzing aan een aanbieder. */
  readonly toewijzing: Toewijzingsstand | null;
  /** Is er een bericht aan de ouder waarover de kennisgever nog niet klaar is? */
  readonly mailOpen: boolean;
  readonly taken: readonly Jeugdtaak[];
}): Dossierpunt[] {
  const punten: Dossierpunt[] = [];
  if (!dossier.bekendgemaakt) punten.push('besluit niet bekendgemaakt');
  // Afgekeurd, uitgebleven en zonder bericht geven een taak. Sloot de consulent die af, dan is het buiten het systeem geregeld.
  if (dossier.toewijzing === 'klaargezet' || dossier.toewijzing === 'verzonden') punten.push('toewijzing onderweg');
  if (dossier.mailOpen) punten.push('mail niet verstuurd');
  // [P] Dat het kind twaalf is, houdt niets tegen: die taak gaat nooit dicht, want het kind blijft twaalf of ouder.
  if (dossier.taken.some((taak) => taak !== 'kind twaalf geworden')) punten.push('open taak');
  return punten;
}

/** De bewaring van een gesloten dossier; zonder einddatum van de toekenning is er geen vroegste dag. */
export type BewaringVanDossier = Omit<BewaringVanZaak, 'vroegsteDagVanVernietigen'> & {
  readonly vroegsteDagVanVernietigen: Kalenderdatum | null;
};

/** Alleen voor een gesloten dossier: een open dossier heeft geen categorie. */
export function bewaringVanDossier(
  /**
   * Is er niets toegekend: trok de ouder de aanvraag in (R-049), wees de gemeente haar af (R-093), behandelde zij haar niet (R-094), of stuurde of sloot
   * zij haar zonder besluit (R-095, R-096)? [Q] Welke categorie dan geldt, weet de archivaris; tot dan geen.
   */
  nietsToegekend: boolean,
  /** Tot wanneer de voorziening is toegekend, of null als dat niet vastligt. */
  einddatum: Kalenderdatum | null,
  sporen: readonly Vastleggingsspoor[],
  /** De categorieën van Jeugd in deze gemeente; nooit die van een ander domein. */
  categorieen: readonly Bewaarcategorie[],
  vandaag: Kalenderdatum,
): BewaringVanDossier | typeof GEEN_CATEGORIE {
  const categorie = categorieBij(nietsToegekend ? null : 'verstrekt', categorieen);
  if (categorie === null) return GEEN_CATEGORIE;
  const bewaring = bewaringBij(categorie, laatsteWijziging(sporen, vandaag));
  if (einddatum === null) return { ...bewaring, vroegsteDagVanVernietigen: null };
  const begin = einddatum > bewaring.laatsteWijziging ? einddatum : bewaring.laatsteWijziging;
  return { ...bewaring, vroegsteDagVanVernietigen: vroegsteDagVanVernietigen(begin, categorie.bewaartermijnJaren) };
}
