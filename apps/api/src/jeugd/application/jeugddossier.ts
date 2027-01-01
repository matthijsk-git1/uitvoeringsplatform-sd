import type { GEEN_CATEGORIE } from '../../archief/domain/bewaartermijn.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Jeugdbesluit } from '../domain/besluit.js';
import { type BewaringVanDossier, bewaringVanDossier, type Dossierpunt, watNogOpenstaat } from '../domain/dossier.js';
import type { Toewijzingsstand } from '../domain/aanbiedertoewijzing.js';
import { type Jeugdtaak, takenNaSluiten } from '../domain/taken.js';
import type { VastgelegdeToewijzing } from './aanbiedertoewijzingsopslag.js';
import type { JeugdaanvraagMetToewijzing, Jeugdwerkopslag, Taakafsluiting } from './jeugdwerkopslag.js';

// R-046 Hoe het met een dossier staat (docs/context/jeugd/regels.md): wat het sluiten tegenhoudt, en na het sluiten hoe lang de
// gemeente het bewaart. Afgeleid, nooit opgeslagen (ADR-0029, ADR-0040).

export interface DossierVoorDeConsulent {
  /** ISO-tijdstip, of null zolang het dossier open is. */
  readonly geslotenOp: string | null;
  /** Wat het sluiten nu in de weg staat; leeg als het kan, en leeg na het sluiten. */
  readonly openstaand: readonly Dossierpunt[];
  /** De laatste dag waarop bezwaar kan; null zolang er geen besluit is. Bezwaar houdt het sluiten niet tegen. */
  readonly bezwaarTot: Kalenderdatum | null;
  /** Null zolang het dossier open is: dan heeft het geen categorie. */
  readonly bewaring: BewaringVanDossier | typeof GEEN_CATEGORIE | null;
}

/** Hoeveel antwoorden van de aanbieder er zijn. */
export const aantalRetouren = (toewijzing: VastgelegdeToewijzing | undefined): number =>
  (toewijzing?.berichten ?? []).filter((b) => b.retour !== null).length;

/** De taak die een gesloten dossier nog kan hebben: een antwoord van de aanbieder dat er bij het sluiten nog niet was. */
export const takenVanGesloten = (
  retourenBijSluiten: number,
  toewijzing: VastgelegdeToewijzing | undefined,
  afgesloten: readonly Taakafsluiting[],
): Jeugdtaak[] =>
  takenNaSluiten(aantalRetouren(toewijzing), [
    retourenBijSluiten,
    ...afgesloten.flatMap((a) => (a.taak === 'retourbericht na sluiten' ? (a.retourenGezien ?? []) : [])),
  ]);

/**
 * De aanvragen waar nog iets mee te doen is. Is een dossier dicht en is er ook geen antwoord van de aanbieder te lezen, dan staat het in
 * geen enkele lijst met werk. In één keer voor de hele lijst: een team heeft na jaren duizenden gesloten dossiers (AUD-089).
 */
export async function zonderAfgedane<T extends Pick<JeugdaanvraagMetToewijzing, 'id' | 'retourenBijSluiten'>>(
  opslag: Pick<Jeugdwerkopslag, 'retouren'>,
  aanvragen: readonly T[],
): Promise<T[]> {
  const gesloten = aanvragen.filter((a) => a.retourenBijSluiten !== null).map((a) => a.id);
  const retouren = await opslag.retouren(gesloten);
  return aanvragen.filter(({ id, retourenBijSluiten }) => {
    if (retourenBijSluiten === null) return true;
    const { aantal, gezien } = retouren.get(id) ?? { aantal: 0, gezien: 0 };
    return takenNaSluiten(aantal, [retourenBijSluiten, gezien]).length > 0;
  });
}

export const isAfgedaan = async (
  opslag: Pick<Jeugdwerkopslag, 'retouren'>,
  aanvraag: Pick<JeugdaanvraagMetToewijzing, 'id' | 'retourenBijSluiten'>,
): Promise<boolean> => (await zonderAfgedane(opslag, [aanvraag])).length === 0;

export async function dossierVan(
  opslag: Pick<Jeugdwerkopslag, 'heeftOpenMail' | 'bewaarcategorieen' | 'sporen'>,
  { id, geslotenOp }: Pick<JeugdaanvraagMetToewijzing, 'id' | 'geslotenOp'>,
  zaak: {
    readonly bekendmaking: Jeugdbesluit | undefined;
    readonly ingetrokken: boolean;
    readonly toewijzing: Toewijzingsstand | null;
    readonly taken: readonly Jeugdtaak[];
  },
  vandaag: Kalenderdatum,
): Promise<DossierVoorDeConsulent> {
  const besluit = zaak.bekendmaking;
  const bezwaarTot = besluit?.bezwaarTot ?? null;
  if (geslotenOp === null) {
    const { toewijzing, taken } = zaak;
    const openstaand = watNogOpenstaat({
      bekendgemaakt: besluit !== undefined,
      toewijzing,
      mailOpen: await opslag.heeftOpenMail(id),
      taken,
    });
    return { geslotenOp, openstaand, bezwaarTot, bewaring: null };
  }
  const bewaring = bewaringVanDossier(
    zaak.ingetrokken || besluit?.uitkomst === 'afwijzing',
    besluit === undefined || besluit.uitkomst === 'afwijzing' ? null : besluit.einddatum,
    await opslag.sporen(id),
    await opslag.bewaarcategorieen(),
    vandaag,
  );
  return { geslotenOp, openstaand: [], bezwaarTot, bewaring };
}
