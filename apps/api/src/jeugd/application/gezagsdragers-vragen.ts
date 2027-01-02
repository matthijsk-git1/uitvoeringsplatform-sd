import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Brp } from '../../personen/application/brp.js';
import type { Gezagsbron } from '../../personen/application/gezagsbron.js';
import { koppelOpBsn } from '../../personen/application/koppel-op-bsn.js';
import { type Bsn, parseBsn } from '../../personen/domain/koppelen.js';
import {
  type Gezagshandeling,
  gezagHoudtTegen,
  type Gezagsvaststelling,
  type Gezagsvraagrij,
  type RedenGezag,
  stelGezagVast,
} from '../domain/gezagsdragers.js';
import type { Jeugdwerkopslag, Jeugdwerktransacties } from './jeugdwerkopslag.js';
import { gezagVolgens } from './kinderen-toetsen.js';

// R-114 Aan wie de gemeente schrijft als er geen aanvrager is (docs/context/jeugd/regels.md; ADR-0043, aanvulling 2027-01-02): elke ouder die volgens de bron op dit
// moment het ouderlijk gezag heeft. De bron wordt buiten een transactie gevraagd; het antwoord wordt vastgelegd in die van de handeling. Zo'n vraag is bewijs, geen
// toegang: een ouder ziet er in het portaal niets door.

export interface GevraagdGezag {
  readonly uitkomst: Gezagsvaststelling;
  /** Legt de vraag vast, in de transactie van de handeling, en koppelt de ouders op BSN. */
  readonly legVast: (opslag: Jeugdwerkopslag) => Promise<Gezagsvraagrij>;
}

export class GezagsdragersVragen {
  constructor(
    /** Met een tijdslimiet (`metTijdslimiet`): te laat telt als niet bereikbaar. */
    private readonly bron: Gezagsbron,
    private readonly brp: Brp,
    private readonly transacties: Jeugdwerktransacties,
    private readonly nieuwId: () => string,
  ) {}

  /** De BSN's komen niet verder dan hier. */
  async vraag(
    gemeente: GemeenteId,
    { id: aanvraag, jeugdige }: { readonly id: string; readonly jeugdige: string },
    handeling: Gezagshandeling,
    tijdstip: string,
  ): Promise<GevraagdGezag> {
    const bsn = await this.transacties.binnen(gemeente, (opslag) => opslag.bsnVan(jeugdige));
    if (bsn === null) throw new Error('Een jeugdige zonder BSN in de administratie');
    const over = await gezagVolgens(this.bron, gemeente, parseBsn(bsn));
    const antwoord = over?.antwoord ?? 'bron niet bereikbaar';
    const inOnderzoek = over?.inOnderzoek ?? false;
    // Een ouder die de BRP niet kent, is niet te koppelen en niet aan te schrijven: dan staat het gezag voor de gemeente niet vast.
    const bekend: Bsn[] = [];
    for (const ouder of new Set(over?.gezagsdragers)) {
      if ((await this.brp.bevraag(gemeente, ouder)) !== undefined) bekend.push(ouder);
    }
    const uitkomst = stelGezagVast({ antwoord, inOnderzoek, ouders: bekend.length });
    return {
      uitkomst,
      legVast: async (opslag) => {
        const ouders: string[] = [];
        for (const ouder of uitkomst === 'vastgesteld' ? bekend : []) {
          const { persoon } = await koppelOpBsn({ brp: this.brp, nieuwId: this.nieuwId }, gemeente, opslag, {
            bsn: ouder,
            herkomst: 'brp',
          });
          ouders.push(persoon);
        }
        const rij: Gezagsvraagrij = {
          id: `JG-${this.nieuwId()}`,
          handeling,
          antwoord,
          inOnderzoek,
          uitkomst,
          ouders,
          tijdstip,
        };
        await opslag.voegGezagsvraagToe({ ...rij, aanvraag, bron: this.bron.naam });
        return rij;
      },
    };
  }
}

/** Voor welke van deze ouders er nu een blokkade geldt (R-039). Met de locks is dat ook straks nog zo. */
export async function geblokkeerdeOuders(
  opslag: Pick<Jeugdwerkopslag, 'laatsteBlokkade' | 'vergrendelBlokkade'>,
  ouders: readonly string[],
  jeugdige: string,
  vergrendel: boolean,
): Promise<readonly { readonly ouder: string; readonly sinds: string }[]> {
  const uit = [];
  // Altijd in dezelfde volgorde, zodat twee handelingen niet op elkaar blijven wachten.
  for (const ouder of [...ouders].sort()) {
    if (vergrendel) await opslag.vergrendelBlokkade({ ouder, jeugdige });
    const blokkade = (await opslag.laatsteBlokkade({ ouder, jeugdige }))?.blokkade;
    if (blokkade) uit.push({ ouder, sinds: blokkade.sinds });
  }
  return uit;
}

/** Wat deze gezagsvraag onder de lock nog in de weg staat, of null. */
export const redenTegenGezag = async (
  opslag: Jeugdwerkopslag,
  vraag: Gezagsvraagrij | undefined,
  jeugdige: string,
): Promise<RedenGezag | null> =>
  gezagHoudtTegen(vraag, (await geblokkeerdeOuders(opslag, vraag?.ouders ?? [], jeugdige, true)).length > 0);
