import type { GemeenteId } from '../../gemeente/gemeente.js';
import { LEGE_BEOORDELING, type NaamVanDeel, ontbreektInBeoordeling } from '../domain/beoordeling.js';
import {
  type Besluitdeel,
  type Besluitstand,
  standVanBesluit,
  type VasteTekst,
  vasteTekst,
} from '../domain/besluit.js';
import type { Berichtgebrek } from '../domain/aanbiedertoewijzing.js';
import { JeugdinvoerGeweigerd } from './eigen-aanvraag.js';
import type { Beoordelingsrij, Besluitstukken, Jeugdwerkopslag } from './jeugdwerkopslag.js';

// R-043 Wat er over een besluit is vastgelegd, voor de consulent en de jeugdbesluitvormer (docs/context/jeugd/regels.md).

export const JEUGDBESLUIT = 'jeugdbesluit';

/** Er mist iets in het besluit, de beoordeling of het bericht voor de aanbieder: 422 met precies wat (V-J12, V-J16). */
export class JeugdbesluitOnvolledig extends JeugdinvoerGeweigerd {
  constructor(readonly ontbreekt: readonly (Besluitdeel | NaamVanDeel | Berichtgebrek)[]) {
    super('onvolledig');
    this.name = 'JeugdbesluitOnvolledig';
  }
}

export const naamVanGemeente = (gemeente: GemeenteId): string => gemeente.charAt(0).toUpperCase() + gemeente.slice(1);

export interface Besluitoverzicht {
  readonly stukken: Besluitstukken;
  readonly stand: Besluitstand;
  /** De laatste versie van de beoordeling. */
  readonly beoordeling: Beoordelingsrij | undefined;
  /** Wat er nog in de beoordeling moet (V-J12). */
  readonly beoordelingOntbreekt: readonly NaamVanDeel[];
}

/** Alles wat over het besluit is vastgelegd, en de stand die daaruit volgt. */
export async function leesBesluit(
  opslag: Pick<Jeugdwerkopslag, 'besluitstukken' | 'laatsteBeoordeling'>,
  aanvraag: string,
): Promise<Besluitoverzicht> {
  const stukken = await opslag.besluitstukken(aanvraag);
  const beoordeling = await opslag.laatsteBeoordeling(aanvraag);
  const versie = stukken.laatste?.versie ?? 0;
  return {
    stukken,
    beoordeling,
    beoordelingOntbreekt: ontbreektInBeoordeling(beoordeling?.beoordeling ?? LEGE_BEOORDELING),
    stand: standVanBesluit({
      versie,
      aangeboden: stukken.aanbiedingen.some((a) => a.concept === versie && a.beoordeling === beoordeling?.versie),
      vastgesteld: stukken.vastgesteld !== undefined,
      bekendgemaakt: stukken.bekendmaking !== undefined,
      ingetrokken: stukken.intrekking !== undefined,
    }),
  };
}

/** Waarom er aan het besluit niets meer verandert, of null zolang het nog kan. */
export const redenNietMeerTeWijzigen = (stand: Besluitstand): string | null => {
  if (stand === 'bekendgemaakt') return 'al bekendgemaakt';
  if (stand === 'ingetrokken') return 'ingetrokken';
  return stand === 'vastgesteld, nog te versturen' ? 'al vastgesteld' : null;
};

export const vasteTekstVan = async (
  opslag: Pick<Jeugdwerkopslag, 'ondertekening'>,
  gemeente: GemeenteId,
): Promise<VasteTekst> => vasteTekst({ gemeente: naamVanGemeente(gemeente), ...(await opslag.ondertekening()) });
