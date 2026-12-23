import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { AangenomenBericht, Aanbieding, BerichtVoorDeKeten, Keten } from '../../application/keten.js';
import type { Berichtheader } from '../istandaard/bericht-301.js';
import type { Standaardberichten } from '../istandaard/standaardberichten.js';

// De nagebootste keten (ADR-0038, optie 5A): een adapter in het proces van de verzender. Er gaat niets naar buiten.
// Ze doet wat het berichtenverkeer doet, voor zover de PoC dat nodig heeft:
// - bij het aanbieden toetst ze de XML tegen de XSD van het toewijzingsbericht, zoals VECOZO (B-046); een bericht dat niet past,
//   is een technische fout;
// - het retourbericht heeft de header van het heenbericht (het domein levert hem, zonder persoonsgegevens), zonder retourcodes (goedgekeurd) of met een
//   retourcode op de header (afgekeurd), getoetst tegen de XSD (B-002 en B-061, IV028).
// Zonder aanwijzing: aannemen en goedkeuren. De aanwijzing per aanvraag levert het domein uit zijn eigen tabel
// (migratie 0033 en 0052; alleen de beheerrol schrijft): `afkeuren`, `geen antwoord` of `transportfout`. Ze wordt gelezen op
// het moment van de vraag; de keten onthoudt zelf niets, zodat een herstart niets verandert.
// [A] De retourcode bij een afkeur is synthetisch (`0001`); de codelijst van de standaard is niet nagebootst.

export const GEDRAG = ['goedkeuren', 'afkeuren', 'geen antwoord', 'transportfout'] as const;
export type Gedrag = (typeof GEDRAG)[number];

/** Zonder aanwijzing, of met een onbekende: goedkeuren. */
export const gedragUit = (waarde: string | undefined): Gedrag => GEDRAG.find((g) => g === waarde) ?? 'goedkeuren';

/** [A] Synthetisch; zie hierboven. */
export const RETOURCODE_BIJ_AFKEUR = '0001';

/** Leest wat de nagebootste keten met de berichten van de aanvraag bij dit bericht moet doen. */
export type LeesAanwijzing = (gemeente: GemeenteId, bericht: string) => Promise<Gedrag>;

/** Leest de header van dit bericht, die het retourbericht overneemt; undefined als er geen geldig heenbericht is. */
export type LeesKop = (gemeente: GemeenteId, bericht: string) => Promise<Berichtheader | undefined>;

export class NagebootsteKeten implements Keten {
  constructor(
    private readonly berichten: Standaardberichten,
    private readonly aanwijzing: LeesAanwijzing,
    private readonly kop: LeesKop,
    /** De dag van vandaag in Nederland (JJJJ-MM-DD): de dagtekening van het retourbericht. */
    private readonly vandaag: () => string,
  ) {}

  async biedAan(gemeente: GemeenteId, bericht: BerichtVoorDeKeten): Promise<Aanbieding> {
    if ((await this.aanwijzing(gemeente, bericht.id)) === 'transportfout') return 'transportfout';
    return this.berichten.headerVanToewijzing(bericht.inhoud) === undefined ? 'transportfout' : 'aangenomen';
  }

  async haalRetourOp(gemeente: GemeenteId, bericht: AangenomenBericht): Promise<string | undefined> {
    const gedrag = await this.aanwijzing(gemeente, bericht.id);
    if (gedrag === 'geen antwoord' || gedrag === 'transportfout') return undefined;
    const header = await this.kop(gemeente, bericht.id);
    if (header === undefined) return undefined;
    return this.berichten.maakRetourbericht({
      ...header,
      // Hoogstens twaalf posities; de identificatie van het heenbericht is een nummer van hoogstens tien cijfers.
      identificatieRetour: `R${header.identificatie}`.slice(0, 12),
      dagtekeningRetour: this.vandaag(),
      retourcodes: gedrag === 'afkeuren' ? [RETOURCODE_BIJ_AFKEUR] : [],
    });
  }
}
