import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Bekendmakingskanaal } from '../domain/besluit.js';
import { kanaalBijEinde, type OverDeAanvraag } from '../domain/zaakeinde.js';
import { type EigenAanvraag, type EigenAanvraagVanOuder, JeugdinvoerGeweigerd } from './eigen-aanvraag.js';
import { gezagOnderSlot } from './gezag-vragen.js';
import type { Jeugdwerkopslag } from './jeugdwerkopslag.js';
import { zaakdeelVan } from './jeugdzaken-behandelen.js';
import type { GetoetsteAanvrager } from './kinderen-toetsen.js';

// Wat doorsturen (R-095) en sluiten zonder besluit (R-096) delen (docs/context/jeugd/regels.md; ADR-0055): hoe de ouder het hoort, na de toets van
// R-039, en waar de bevestiging over gaat.

/** Hoe de ouder het hoort. Zwijgt de bron, dan gebeurt er niets: of er iets uit mag, is dan niet te zeggen. */
export async function kanaalNaToets(
  opslag: Jeugdwerkopslag,
  aanvraag: EigenAanvraagVanOuder,
  aanvrager: GetoetsteAanvrager,
  zaak: Awaited<ReturnType<typeof zaakdeelVan>>,
): Promise<{ readonly kanaal: Bekendmakingskanaal | null } | { readonly weigering: Error }> {
  const uitkomst = await gezagOnderSlot(opslag, aanvraag, aanvrager);
  if (uitkomst === 'bron niet bereikbaar') return { weigering: new JeugdinvoerGeweigerd('gezagsbron niet bereikbaar') };
  return { kanaal: kanaalBijEinde(uitkomst, { instemming: zaak.instemmingPortaal, leeftijd: zaak.kind.leeftijd }) };
}

/** De namen zoals ze op deze dag in de bevestiging staan. */
export async function overDeAanvraag(
  opslag: Jeugdwerkopslag,
  aanvraag: EigenAanvraag,
  dag: Kalenderdatum,
): Promise<OverDeAanvraag & { readonly zaak: Awaited<ReturnType<typeof zaakdeelVan>> }> {
  const zaak = await zaakdeelVan(opslag, aanvraag, dag);
  return { aanvraagdatum: zaak.datumVanOntvangst, voorziening: zaak.voorziening, kind: zaak.kind.naam, zaak };
}
