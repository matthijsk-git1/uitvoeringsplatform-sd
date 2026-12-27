import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { magBehandelen, type Medewerker } from './poorten.js';
import type { Taaktransacties } from './taakopslag.js';

// R-010 De taak `overdracht` afhandelen (besluit 6 in docs/ontwerp/plan-vervolg-in-sporen.md, akkoord van Matthijs op
// 2026-12-05; ADR-0029, aanvulling 2026-12-05). De consulent aan wie de melding nu is toegewezen, handelt de taak af
// met één handeling, met het doel `onderzoek`. Eén auditregel `taak afhandelen` op de taak. [P] De naam van de
// handeling in het scherm en in de audit ligt ter beoordeling voor in de pull request van deze stap.
// Weigeren, eerst de toegang (ADR-0020): geen toegang, een onbekende taak of een taak van een andere soort 404, op de
// melding; al afgehandeld 409. Elke weigering schrijft `taak afhandelen geweigerd`; even bezet `taak afhandelen bezet`
// (ADR-0033, 503). Tegelijk: na de lock ziet een tweede afhandeling de eerste (409).

const DOEL: Doel = 'onderzoek';
const HANDELING = 'taak afhandelen';

/** De taak is al afgehandeld; een afhandeling verandert niet meer. */
export class TaakAlAfgehandeld extends Error {
  constructor() {
    super('De taak is al afgehandeld');
    this.name = 'TaakAlAfgehandeld';
  }
}

export interface Afgehandeld {
  readonly taak: string;
  readonly status: 'afgehandeld';
}

/** Vaste velden van het antwoord; een test bewaakt ze. */
export const AFGEHANDELD_VELDEN = ['taak', 'status'] as const satisfies readonly (keyof Afgehandeld)[];

type Uitkomst = { readonly gelukt: Afgehandeld } | { readonly weigering: Error };

export class OverdrachtAfhandelen {
  constructor(
    private readonly transacties: Taaktransacties,
    private readonly nu: () => string,
  ) {}

  async handelAf(medewerker: Medewerker, melding: string, taak: string): Promise<Afgehandeld> {
    const regel = (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling,
      objecttype,
      objectId,
      doel: DOEL,
    });
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Uitkomst> => {
          // De weigering in dezelfde transactie; die commit, want er gaat geen fout door (zoals bij de correctie).
          const weiger = async (weigering: Error, objecttype: string, objectId: string): Promise<Uitkomst> => {
            await opslag.schrijfAudit(regel(`${HANDELING} geweigerd`, objecttype, objectId));
            return { weigering };
          };
          if (!magBehandelen(medewerker, await opslag.vergrendelMelding(melding), DOEL)) {
            return weiger(new MeldingNietGevonden(), 'melding', melding);
          }
          const gevonden = await opslag.taak(melding, taak);
          if (gevonden === undefined || gevonden.soort !== 'overdracht') {
            return weiger(new MeldingNietGevonden(), 'melding', melding);
          }
          // Een nieuwere overdracht liet haar vervallen (AUD-067): ook dan valt er niets meer af te handelen.
          if (gevonden.afgehandeld !== null || gevonden.vervallen) return weiger(new TaakAlAfgehandeld(), 'taak', taak);
          await opslag.handelAf(taak, medewerker.id, this.nu());
          await opslag.schrijfAudit(regel(HANDELING, 'taak', taak));
          return { gelukt: { taak, status: 'afgehandeld' } };
        }),
      auditInNieuweTransactie(this.transacties, medewerker.gemeente, regel(`${HANDELING} bezet`, 'melding', melding)),
    );
    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }
}
