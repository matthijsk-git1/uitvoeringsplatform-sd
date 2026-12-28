import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { centen, som } from '../domain/centen.js';
import { isVervolgkern } from '../domain/inkomensbesluit.js';
import type { VastgelegdFeit } from '../domain/inkomensfeit.js';
import type { Raadsbesluit } from '../domain/raadsbesluit.js';
import { type Vervolg, vervolgOp, type Vervolgtaak, vervolgtaken } from '../domain/vervolg.js';
import { EERSTE_BESLUIT } from './inkomensbesluitstukken.js';
import type {
  Afhandeling,
  BesluitInDeReeks,
  Besluitstukken,
  Inkomenswerkopslag,
  NakomendStuk,
} from './inkomenswerkopslag.js';

// R-070 Wat er na een toekenning veranderde (docs/context/inkomen/regels.md). Alleen lezen: vastleggen doet `bijstand-vervolgen.ts`.

/** Een feit van na het besluit. */
export type Vervolgfeit = VastgelegdFeit & {
  /** Alleen bij een eigen bijdrage: wat er verder in het besluit van de Raad staat. */
  readonly raadsbesluit: Raadsbesluit | null;
  /** Een later feit corrigeerde dit. */
  readonly gecorrigeerd: boolean;
  readonly afgehandeld: Afhandeling | null;
};

export interface Vervolgstand {
  readonly vervolg: Vervolg | null;
  readonly taken: readonly Vervolgtaak[];
  /** De stukken van na de toekenning, op volgorde van toevoegen (V-I34). */
  readonly stukken: readonly NakomendStuk[];
  /** Het laatste feit waar het eerste besluit op rust; null zonder toekenning. */
  readonly bijBesluit: number | null;
  /** Elk vastgesteld besluit, op volgorde. */
  readonly reeks: readonly BesluitInDeReeks[];
}

/** Het bedrag van een vastgestelde toekenning, en het laatste feit waar ze op rust; anders null. */
export function toekenningUit({ besluit, concept }: Pick<Besluitstukken, 'besluit' | 'concept'>) {
  if (besluit?.kern.soort !== 'toekenning' || concept === undefined) return null;
  return { bedrag: besluit.kern.bedrag, feit: concept.rustOp.feit };
}

/** Wat er na een toekenning veranderde, en wat er dus te doen is. */
export async function leesVervolg(
  opslag: Inkomenswerkopslag,
  aanvraag: string,
  vandaag: Kalenderdatum,
): Promise<Vervolgstand> {
  const reeks = await opslag.vastgesteldeBesluiten(aanvraag);
  const toegekend = toekenningUit(await opslag.besluitstukken(aanvraag, EERSTE_BESLUIT));
  if (toegekend === null) return { vervolg: null, taken: [], stukken: [], bijBesluit: null, reeks };
  const { feit } = toegekend;
  // Na het besluit komt er geen berekening meer bij: dit is die van het besluit.
  const berekening = (await opslag.laatsteBerekening(aanvraag))?.berekening;
  if (berekening === undefined) throw new Error('Een toekenning zonder berekening');
  const feiten = await opslag.feiten(aanvraag);
  const eerder = reeks.map((b) => b.besluit.kern).filter(isVervolgkern);
  const vervolg = vervolgOp(
    { ...toegekend, berekening },
    feiten,
    eerder.map((kern) => kern.hoogstens),
    vandaag,
  );
  const gevorderd = eerder.map((kern) => (kern.soort === 'terugvordering' ? kern.bedrag : centen(0)));
  const afgehandeld = new Set((await opslag.afhandelingen(aanvraag)).keys());
  const stukken = await opslag.nakomendeStukken(aanvraag);
  const taken: Vervolgtaak[] = [
    ...stukken.filter((s) => s.afgehandeld === null).map((s) => ({ soort: 'stuk beoordelen' as const, stuk: s.id })),
    ...vervolgtaken(feiten, feit, vervolg, afgehandeld, vandaag, som(gevorderd)),
  ];
  return { vervolg, taken, stukken, bijBesluit: feit, reeks };
}

/** De feiten van na het eerste besluit, op volgorde van vastleggen. */
export async function vervolgfeiten(
  opslag: Inkomenswerkopslag,
  id: string,
  bijBesluit: number | null,
): Promise<readonly Vervolgfeit[]> {
  if (bijBesluit === null) return [];
  const feiten = await opslag.feiten(id);
  const besluiten = await opslag.raadsbesluiten(id);
  const afhandelingen = await opslag.afhandelingen(id);
  const gecorrigeerd = new Set(feiten.map((f) => f.vervangt));
  return feiten
    .filter((f) => f.volgnummer > bijBesluit)
    .map((f) => ({
      ...f,
      raadsbesluit: besluiten.get(f.volgnummer) ?? null,
      gecorrigeerd: gecorrigeerd.has(f.volgnummer),
      afgehandeld: afhandelingen.get(f.volgnummer) ?? null,
    }));
}
