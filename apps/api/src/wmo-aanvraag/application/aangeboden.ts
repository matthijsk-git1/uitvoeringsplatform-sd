import { isGestopt, isOpHuidigAanbod } from '../../berichtenverkeer/domain/aanbod.js';
import {
  type Besluitinrichting,
  isOpHuidigeInrichting,
  isOpLaatsteVerslag,
  type Stand,
  standVan,
} from '../domain/conceptbeschikking.js';
import type { AangebodenAanvraag } from './beschikkingopslag.js';

// De stand van een aangeboden besluit in een lijst (R-029): dezelfde voor de lijst Besluiten en voor "wacht op" in de werkvoorraden (R-004
// van wmo-melding), zodat ze nooit iets anders zeggen.

export const standVanAangeboden = (
  aangeboden: Pick<
    AangebodenAanvraag,
    'uitkomst' | 'verslagversie' | 'inrichting' | 'aanbod' | 'huidigAanbod' | 'ingangsdatum' | 'laatsteDag'
  >,
  instelling: Besluitinrichting,
  /** Undefined als er geen verslag is verstrekt. */
  laatsteVerslagversie: number | undefined,
): Stand =>
  standVan({
    toets: instelling.toets,
    // Een aangeboden aanvraag is nog niet vastgesteld of ingetrokken.
    ingetrokken: false,
    vastgesteld: false,
    bekendgemaakt: false,
    aangeboden: true,
    uitkomst: aangeboden.uitkomst,
    opHuidigeInrichting: isOpHuidigeInrichting(aangeboden.inrichting, instelling),
    opLaatsteVerslag: isOpLaatsteVerslag(aangeboden.verslagversie, laatsteVerslagversie),
    opHuidigAanbod: isOpHuidigAanbod(aangeboden.aanbod, aangeboden.huidigAanbod),
    productBeeindigd: isGestopt(aangeboden.laatsteDag, aangeboden.ingangsdatum),
  });

/** Wie nu iets met het besluit moet doen; null als het weer bij de consulent ligt. */
export function besluitWachtOp(...gegevens: Parameters<typeof standVanAangeboden>): 'toetser' | 'besluitvormer' | null {
  const stand = standVanAangeboden(...gegevens);
  if (stand === 'wacht op toets') return 'toetser';
  return stand === 'wacht op vaststellen' ? 'besluitvormer' : null;
}
