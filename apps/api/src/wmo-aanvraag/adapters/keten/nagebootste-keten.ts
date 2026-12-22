import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Aanbieding, BerichtVoorDeKeten, Keten } from '../../../berichtenverkeer/application/keten.js';
import type { IwmoBerichten } from '../iwmo/iwmo-berichten.js';
import { leesHeaderWmo301 } from '../iwmo/wmo301.js';
import type { IwmoXsd } from '../iwmo/xsd.js';

// De nagebootste keten (ADR-0038, optie 5A): een adapter in het proces van de verzender. Er gaat niets naar buiten.
// Ze doet wat het berichtenverkeer doet, voor zover de PoC dat nodig heeft:
// - bij het aanbieden toetst ze de XML tegen de XSD van de WMO301, zoals VECOZO (B-046); een bericht dat niet past,
//   is een technische fout;
// - het retourbericht is een WMO302 met de header van het heenbericht, zonder retourcodes (goedgekeurd) of met een
//   retourcode op de header (afgekeurd), getoetst tegen de XSD (B-002 IV028).
// Zonder aanwijzing: aannemen en goedkeuren. De aanwijzing per aanvraag staat in `nagebootste_keten_aanwijzing`
// (migratie 0033; alleen de beheerrol schrijft): `afkeuren`, `geen antwoord` of `transportfout`. Ze wordt gelezen op
// het moment van de vraag; de keten onthoudt zelf niets, zodat een herstart niets verandert.
// [A] De retourcode bij een afkeur is synthetisch (`0001`); de codelijst van de standaard is niet nagebootst.

export const GEDRAG = ['goedkeuren', 'afkeuren', 'geen antwoord', 'transportfout'] as const;
export type Gedrag = (typeof GEDRAG)[number];

/** [A] Synthetisch; zie hierboven. */
export const RETOURCODE_BIJ_AFKEUR = '0001';

/** Leest wat de nagebootste keten met de berichten van de aanvraag bij dit bericht moet doen. */
export type LeesAanwijzing = (gemeente: GemeenteId, bericht: string) => Promise<Gedrag>;

export function aanwijzingUitDatabase(databases: GemeenteDatabases): LeesAanwijzing {
  return async (gemeente, bericht) => {
    const rij = await databases
      .voor(gemeente)
      .selectFrom('uitgaand_bericht as b')
      .innerJoin('toewijzing_aanbieder as t', 't.id', 'b.toewijzing')
      .innerJoin('nagebootste_keten_aanwijzing as n', 'n.aanvraag', 't.aanvraag')
      .select('n.gedrag')
      .where('b.id', '=', bericht)
      .executeTakeFirst();
    return GEDRAG.find((g) => g === rij?.gedrag) ?? 'goedkeuren';
  };
}

export class NagebootsteKeten implements Keten {
  constructor(
    private readonly xsd: IwmoXsd,
    private readonly berichten: IwmoBerichten,
    private readonly aanwijzing: LeesAanwijzing,
    /** De dag van vandaag in Nederland (JJJJ-MM-DD): de dagtekening van het retourbericht. */
    private readonly vandaag: () => string,
  ) {}

  async biedAan(gemeente: GemeenteId, bericht: BerichtVoorDeKeten): Promise<Aanbieding> {
    if ((await this.aanwijzing(gemeente, bericht.id)) === 'transportfout') return 'transportfout';
    return this.xsd.metGeldigDocument('WMO301', bericht.inhoud, () => undefined).geldig
      ? 'aangenomen'
      : 'transportfout';
  }

  async haalRetourOp(gemeente: GemeenteId, bericht: BerichtVoorDeKeten): Promise<string | undefined> {
    const gedrag = await this.aanwijzing(gemeente, bericht.id);
    if (gedrag === 'geen antwoord' || gedrag === 'transportfout') return undefined;
    const gelezen = this.xsd.metGeldigDocument('WMO301', bericht.inhoud, leesHeaderWmo301);
    if (!gelezen.geldig) return undefined;
    return this.berichten.maakRetourbericht({
      ...gelezen.uitkomst,
      // Hoogstens twaalf posities; de identificatie van het heenbericht is een nummer van hoogstens tien cijfers.
      identificatieRetour: `R${gelezen.uitkomst.identificatie}`.slice(0, 12),
      dagtekeningRetour: this.vandaag(),
      retourcodes: gedrag === 'afkeuren' ? [RETOURCODE_BIJ_AFKEUR] : [],
    });
  }
}
