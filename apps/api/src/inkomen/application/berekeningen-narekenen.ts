import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Bijstandsberekening, isGelijk, rekenNa } from '../domain/bijstandsberekening.js';
import { REKENREGELS } from '../domain/berekening.js';
import type { Rekenregels } from '../domain/rekenregels.js';
import { BEREKENING } from './bijstand-berekenen.js';

// R-067 (ADR-0048, "De berekening"): rekent elke bewaarde berekening van een gemeente opnieuw uit, met haar eigen regels, invoer en bedragen. Zo valt
// op dat iemand een oude versie van de regels veranderde, of dat er in de database iets is veranderd. Een beheercommando, geen route. Het verandert geen
// berekening; een mens zoekt uit wat er aan de hand is.

export const NAREKENAAR = { id: 'narekenaar', rollen: ['systeem'] } as const;
const DOEL: Doel = 'berekeningen narekenen';

/** Zoveel berekeningen per transactie. */
const PER_KEER = 100;

export interface Berekeningsleutel {
  readonly aanvraag: string;
  readonly volgnummer: number;
}

export interface TeNarekenen extends Berekeningsleutel {
  readonly berekening: Bijstandsberekening;
  readonly aangevraagdOp: Kalenderdatum;
}

/** Eén transactie op de database van de gemeente, met de rol van Inkomen. */
export interface Narekentransactie {
  /** De eerste `aantal` berekeningen na deze, in een vaste volgorde. */
  volgende(na: Berekeningsleutel | undefined, aantal: number): Promise<readonly TeNarekenen[]>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Narekenopslag {
  binnen<T>(gemeente: GemeenteId, werk: (transactie: Narekentransactie) => Promise<T>): Promise<T>;
}

export interface Narekenverslag {
  readonly gelijk: number;
  /** De berekeningen die nu iets anders geven, of niet meer na te rekenen zijn. */
  readonly anders: readonly Berekeningsleutel[];
}

export class BerekeningenNarekenen {
  constructor(
    private readonly opslag: Narekenopslag,
    /** Alleen een test geeft andere regels mee. */
    private readonly versies: readonly Rekenregels[] = REKENREGELS,
  ) {
    eisDoel(NAREKENAAR, DOEL);
  }

  /** Een regel in de audit voor de ronde, en een voor elke berekening die het verslag noemt. Een bedrag komt nergens. */
  async ronde(gemeente: GemeenteId): Promise<Narekenverslag> {
    await this.opslag.binnen(gemeente, (t) => t.schrijfAudit(auditregel('berekeningen narekenen', gemeente)));
    const anders: Berekeningsleutel[] = [];
    let gelijk = 0;
    let na: Berekeningsleutel | undefined;
    for (;;) {
      const vanaf = na;
      const { gelezen, afwijkend } = await this.opslag.binnen(gemeente, async (t) => {
        const deel = await t.volgende(vanaf, PER_KEER);
        const verschillen = deel
          .filter((b) => !this.#klopt(b))
          .map(({ aanvraag, volgnummer }) => ({ aanvraag, volgnummer }));
        for (const v of verschillen) await t.schrijfAudit(auditregel('narekenen geeft iets anders', idVan(v)));
        return { gelezen: deel, afwijkend: verschillen };
      });
      gelijk += gelezen.length - afwijkend.length;
      anders.push(...afwijkend);
      na = gelezen.at(-1);
      if (gelezen.length < PER_KEER) return { gelijk, anders };
    }
  }

  #klopt({ berekening, aangevraagdOp }: TeNarekenen): boolean {
    try {
      return isGelijk(rekenNa(berekening, aangevraagdOp, this.versies), berekening);
    } catch {
      // Haar versie van de regels staat niet meer in de code, of weigert nu deze invoer. De fout zelf kan een bedrag noemen.
      return false;
    }
  }
}

export const idVan = ({ aanvraag, volgnummer }: Berekeningsleutel) => `${aanvraag}/${volgnummer}`;

const auditregel = (handeling: string, objectId: string): AuditRegel => ({
  actor: NAREKENAAR.id,
  actortype: 'systeem',
  handeling,
  objecttype: BEREKENING,
  objectId,
  doel: DOEL,
});
