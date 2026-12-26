import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { type Vergelijking, vergelijkPersonen } from '../../personen/domain/vergelijken.js';
import { type FoutGeenDubbele, toetsGeenDubbele, toetstDeGegevens } from '../domain/dubbele-persoon.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { type Afgehandeld, TaakAlAfgehandeld } from './overdracht-afhandelen.js';
import { magBehandelen, type Medewerker } from './poorten.js';
import type { Dubbele, Taakopslag, Taaktransacties } from './taakopslag.js';

// R-006 De taak `mogelijke dubbele persoon` beoordelen (docs/context/wmo-melding/regels.md; AUD-076, akkoord van Matthijs op 2026-12-25; ADR-0029,
// aanvulling 2026-12-25). Alleen de consulent aan wie de melding nu is toegewezen, met het doel `onderzoek`.
// - Vergelijken: zegt van drie gegevens of ze gelijk zijn, en niets anders van de andere persoon. Dat is een raadpleging van beide personen, dus
//   twee auditregels `raadplegen`: op de taak (die hoort bij de persoon van deze melding) en op de andere persoon.
// - Geen dubbele: met een reden uit een vaste lijst. Eén auditregel `taak afhandelen` op de taak; de reden staat bij de afhandeling. De reden
//   "gegevens verschillen" vergelijkt opnieuw, en of ze mag, zegt iets over de andere persoon. Daarom dan ook `raadplegen` op die persoon.
// Weigeren zoals bij de overdracht (overdracht-afhandelen.ts): 404 op de melding, 409 op de taak, elk met een auditregel; 422 bij een invoerfout.

const DOEL: Doel = 'onderzoek';

/** De reden klopt niet; de API geeft de fout als `reden` bij een 422. */
export class RedenGeenDubbeleOngeldig extends Error {
  constructor(readonly reden: FoutGeenDubbele) {
    super('De reden is niet geldig');
    this.name = 'RedenGeenDubbeleOngeldig';
  }
}

export interface VergelekenPersonen extends Vergelijking {
  readonly taak: string;
}

/** Vaste velden van het antwoord; een test bewaakt dat er geen gegeven van de andere persoon bij komt (ADR-0024 P6). */
export const VERGELEKEN_VELDEN = [
  'taak',
  'voornamen',
  'postcode',
  'huisnummer',
] as const satisfies readonly (keyof VergelekenPersonen)[];

type Uitkomst<T> = { readonly gelukt: T } | { readonly weigering: Error };
type Weiger = (weigering: Error, objecttype: string, objectId: string) => Promise<{ readonly weigering: Error }>;

export class DubbelePersoonBeoordelen {
  constructor(
    private readonly transacties: Taaktransacties,
    private readonly nu: () => string,
  ) {}

  async vergelijk(medewerker: Medewerker, melding: string, taak: string): Promise<VergelekenPersonen> {
    return this.#bijDeTaak(medewerker, melding, taak, 'raadplegen', async (opslag, dubbele, regel) => {
      await opslag.schrijfAudit(regel('raadplegen', 'taak', taak));
      await opslag.schrijfAudit(regel('raadplegen', 'persoon', dubbele.kandidaat.id));
      const { voornamen, postcode, huisnummer } = vergelijkPersonen(dubbele.persoon, dubbele.kandidaat);
      return { gelukt: { taak, voornamen, postcode, huisnummer } };
    });
  }

  async geenDubbele(
    medewerker: Medewerker,
    melding: string,
    taak: string,
    reden: string | undefined,
  ): Promise<Afgehandeld> {
    return this.#bijDeTaak(medewerker, melding, taak, 'taak afhandelen', async (opslag, dubbele, regel, weiger) => {
      if (toetstDeGegevens(reden)) await opslag.schrijfAudit(regel('raadplegen', 'persoon', dubbele.kandidaat.id));
      const toets = toetsGeenDubbele(reden, vergelijkPersonen(dubbele.persoon, dubbele.kandidaat));
      if (!toets.geldig) return weiger(new RedenGeenDubbeleOngeldig(toets.fout), 'taak', taak);
      await opslag.handelAf(taak, medewerker.id, this.nu(), toets.reden);
      await opslag.schrijfAudit(regel('taak afhandelen', 'taak', taak));
      return { gelukt: { taak, status: 'afgehandeld' } };
    });
  }

  /** Eerst de lock en de toegang, dan de open taak; elke weigering met een auditregel in dezelfde transactie. */
  async #bijDeTaak<T>(
    medewerker: Medewerker,
    melding: string,
    taak: string,
    handeling: string,
    werk: (
      opslag: Taakopslag,
      dubbele: Dubbele,
      regel: (handeling: string, objecttype: string, objectId: string) => AuditRegel,
      weiger: Weiger,
    ) => Promise<Uitkomst<T>>,
  ): Promise<T> {
    const regel = (wat: string, objecttype: string, objectId: string): AuditRegel => ({
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling: wat,
      objecttype,
      objectId,
      doel: DOEL,
    });
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Uitkomst<T>> => {
          const weiger: Weiger = async (weigering, objecttype, objectId) => {
            await opslag.schrijfAudit(regel(`${handeling} geweigerd`, objecttype, objectId));
            return { weigering };
          };
          const mag = magBehandelen(medewerker, await opslag.vergrendelMelding(melding), DOEL);
          const gevonden = mag ? await opslag.dubbele(melding, taak) : undefined;
          if (gevonden === undefined) return weiger(new MeldingNietGevonden(), 'melding', melding);
          if (gevonden.afgehandeld) return weiger(new TaakAlAfgehandeld(), 'taak', taak);
          return werk(opslag, gevonden, regel, weiger);
        }),
      auditInNieuweTransactie(this.transacties, medewerker.gemeente, regel(`${handeling} bezet`, 'melding', melding)),
    );
    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }
}
