import type { Doel } from '../../autorisatie/domain/doel.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import type { Retourlezer } from '../../berichtenverkeer/application/berichtenformaat.js';
import type { Keten } from '../../berichtenverkeer/application/keten.js';
import {
  type Verzendinstellingen,
  type Verzendopslag as GedeeldeVerzendopslag,
  Verzendproces,
  type Verzendtransacties as GedeeldeVerzendtransacties,
} from '../../berichtenverkeer/application/verzendproces.js';
import type { AanleidingRetourtaak } from '../../wmo-melding/domain/taak.js';
import { type RetourtaakBijBericht, vraagtNieuweTaak } from '../domain/retourtaak.js';

export type { BerichtInWachtrij, NieuwRetourbericht } from '../../berichtenverkeer/application/verzendproces.js';

// R-033 en R-032 Het verzendproces voor de Wmo (docs/context/wmo-aanvraag/regels.md; ADR-0038, optie 4A; ADR-0044, optie 1A).
// Hoe een bericht weggaat en hoe het antwoord erbij komt, staat in `berichtenverkeer`, voor elk domein gelijk. Hier alleen wat van
// de Wmo is:
// - het doel `levering door aanbieder` (B-001 art. 5.2.1), in elke auditregel;
// - de taak `retourbericht` bij de melding van de toewijzing. De taak noemt het bericht en de aanleiding, niets van de cliënt;
// - geen toets vlak voor het verzenden: een toewijzing van de Wmo mag altijd weg.
// De verzender leest geen persoon, melding of beschikking: alleen de wachtrij (ADR-0038, optie 3A).

const DOEL: Doel = 'levering door aanbieder';
const OBJECTTYPE = 'uitgaand bericht';

export interface NieuweRetourtaak {
  readonly melding: string;
  readonly bericht: string;
  readonly aanleiding: AanleidingRetourtaak;
}

/** Binnen de transactie met het slot op één bericht. */
export interface Verzendopslag extends GedeeldeVerzendopslag {
  /** De melding van de toewijzing waar het bericht bij hoort; daar komt de taak (R-032). */
  meldingBij(bericht: string): Promise<string | undefined>;
  /** De taken `retourbericht` bij dit bericht; van de afhandeling alleen dát ze er is (migratie 0064). */
  retourtakenBij(bericht: string): Promise<readonly RetourtaakBijBericht[]>;
  voegRetourtaakToe(taak: NieuweRetourtaak): Promise<void>;
}

export type Verzendtransacties = GedeeldeVerzendtransacties<Verzendopslag>;

export class Ketenverzender extends Verzendproces<Verzendopslag> {
  constructor(
    transacties: Verzendtransacties,
    keten: Keten,
    formaat: Retourlezer,
    instellingen: Verzendinstellingen = {},
    /** De eis van R-005; alleen een test geeft een andere mee, om te zien dat hij bij het opstarten loopt. */
    eis: typeof eisDoel = eisDoel,
  ) {
    super({ doel: DOEL, objecttype: OBJECTTYPE, transacties, keten, formaat, maakTaak }, instellingen, eis);
  }
}

async function maakTaak(bericht: string, aanleiding: AanleidingRetourtaak, opslag: Verzendopslag): Promise<boolean> {
  if (!vraagtNieuweTaak(await opslag.retourtakenBij(bericht), aanleiding)) return false;
  const melding = await opslag.meldingBij(bericht);
  if (melding === undefined) throw new Error('Een uitgaand bericht zonder toewijzing in de database');
  await opslag.voegRetourtaakToe({ melding, bericht, aanleiding });
  return true;
}
