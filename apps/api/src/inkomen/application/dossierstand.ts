import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { laatsteBezwaardag } from '../domain/bekendmaking.js';
import { betaalstandVan } from '../domain/betaling.js';
import {
  bewaringVanInkomensdossier,
  type BewaringVanInkomensdossier,
  type GEEN_CATEGORIE,
} from '../domain/bewaring.js';
import { type Dossierpunt, sluitenVanaf, watNogOpenstaat } from '../domain/dossier.js';
import { isVervolgkern } from '../domain/inkomensbesluit.js';
import { leesVervolg } from './vervolg-lezen.js';
import type { Inkomenswerkopslag } from './inkomenswerkopslag.js';

// R-071 Hoe het met een dossier staat (docs/context/inkomen/regels.md): wat het sluiten tegenhoudt, en vanaf wanneer het een taak is. Afgeleid, nooit opgeslagen
// (ADR-0029). Voor de werkvoorraad en het sluiten dezelfde functie.

export interface Dossierstand {
  /** Wat het sluiten nu in de weg staat; leeg als het kan. */
  readonly openstaand: readonly Dossierpunt[];
  /** Vanaf wanneer het dossier om sluiten vraagt; null zolang er iets openstaat. */
  readonly sluitenVanaf: Kalenderdatum | null;
  /** De laatste dag waarop bezwaar kan tegen het laatste besluit; null zolang er geen is bekendgemaakt. Bezwaar houdt het sluiten niet tegen. */
  readonly bezwaarTot: Kalenderdatum | null;
}

/** Hoe lang het dossier blijft als het op deze dag is gesloten. Leeg zonder besluit, en dan is het niet te sluiten. */
export async function leesBewaring(
  opslag: Inkomenswerkopslag,
  aanvraag: string,
  geslotenOp: Kalenderdatum,
  bezwaarTot: Kalenderdatum | null,
): Promise<BewaringVanInkomensdossier | typeof GEEN_CATEGORIE | null> {
  const kernen = (await opslag.vastgesteldeBesluiten(aanvraag)).map((b) => b.besluit.kern);
  const [eerste] = kernen;
  if (eerste === undefined || isVervolgkern(eerste)) return null;
  const teruggevorderd = kernen.some((kern) => kern.soort === 'terugvordering');
  return bewaringVanInkomensdossier(
    { eersteBesluit: eerste.soort, teruggevorderd, geslotenOp, bezwaarTot },
    await opslag.bewaarcategorieen(),
  );
}

export async function leesDossierstand(
  opslag: Inkomenswerkopslag,
  aanvraag: string,
  vandaag: Kalenderdatum,
): Promise<Dossierstand> {
  const { taken, stukken, reeks } = await leesVervolg(opslag, aanvraag, vandaag);
  const opdracht = await opslag.laatsteBetaalopdracht(aanvraag);
  const bekend = reeks.flatMap((b) => b.bekendmaking ?? []);
  const openstaand = watNogOpenstaat({
    besluiten: reeks.map((b) => ({ bekendgemaakt: b.bekendmaking !== undefined })),
    toegekend: reeks[0]?.besluit.kern.soort === 'toekenning',
    betaling: opdracht === undefined ? null : betaalstandVan(opdracht),
    mailOpen: await opslag.heeftOpenMail(aanvraag),
    taakOpen: taken.length > 0,
  });
  const bezwaarTot = laatsteBezwaardag(bekend);
  if (openstaand.length > 0) return { openstaand, sluitenVanaf: null, bezwaarTot };
  const uitgevoerd = opdracht && (opdracht.afhandeling?.tijdstip ?? (await opslag.uitgevoerdOp(opdracht.kenmerk)));
  const afgehandeld = [
    ...[...(await opslag.afhandelingen(aanvraag)).values()].map((a) => a.tijdstip),
    ...stukken.flatMap((s) => s.afgehandeld?.tijdstip ?? []),
  ];
  const stappen = [
    ...bekend.map((b) => b.bekendgemaaktOp),
    ...[...afgehandeld, ...(uitgevoerd === undefined ? [] : [uitgevoerd])].map(dagInNederland),
  ];
  return { openstaand, sluitenVanaf: sluitenVanaf(stappen), bezwaarTot };
}
