import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../domain/doel.js';
import { toetsInhoud } from '../domain/document.js';
import type { ActorVanInwoner } from './actor-van-inwoner.js';
import { alsCliënt } from './correctie-vragen.js';
import type { Documenttransacties, Inhoudsopslag } from './documentopslag.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { OngeldigeInvoer } from './melding-herverdelen.js';
import type { Inwoner } from './melding-indienen.js';
import { MeldingNietGevonden } from './melding-inzien.js';

// R-020 Persoonlijk plan (docs/context/wmo-melding/regels.md; R-VB3 en de besluiten voor de bouw in
// besluiten-briefing-b.md). De cliënt mag een persoonlijk plan indienen, met minstens zeven dagen
// gelegenheid (B-001 art. 2.3.2 lid 2), en het college betrekt het bij het onderzoek (lid 5) [F]. Eigen
// productregel [P] R-VB3: een plan wordt nooit geweigerd, ook niet na de zevende dag of na het verslag; de
// termijnen veranderen niet. Het plan is een document met soort `persoonlijk plan` en herkomst `inwoner`
// (besluiten-briefing-d.md punt 9; R-018). Het valt buiten het vrijgeven: het is van de inwoner zelf.
// Alleen de cliënt, met doel `persoonlijk plan indienen`; eerst de toegang en de inhoud, dan de inhoud
// naar de objectopslag en in de transactie het document met één auditregel `toevoegen` (ADR-0030).
// Weigeren: niet de cliënt `404`; geen PDF, JPEG of PNG, of groter dan 5 MB `422`; met een auditregel.

const DOEL: Doel = 'persoonlijk plan indienen';

export interface PlanOntvangen {
  readonly melding: string;
  readonly document: string;
  /** ISO-tijdstip van ontvangst. */
  readonly ontvangenOp: string;
}

type Uitkomst<T> = { readonly gelukt: T } | { readonly weigering: Error };

const regel = (wie: ActorVanInwoner, handeling: string, objecttype: string, objectId: string): AuditRegel => ({
  ...wie,
  handeling,
  objecttype,
  objectId,
  doel: DOEL,
});

export class PersoonlijkPlanIndienen {
  constructor(
    private readonly portaal: PortaalLezer,
    private readonly transacties: Documenttransacties,
    private readonly inhoudsopslag: Inhoudsopslag,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  async indienen(inwoner: Inwoner, melding: string, inhoud: Uint8Array): Promise<PlanOntvangen> {
    const tijdstip = this.nu();
    const { persoon, wie } = await alsCliënt(this.portaal, inwoner, melding, DOEL);
    const uitkomst = await this.transacties.binnen(
      inwoner.gemeente,
      async (opslag): Promise<Uitkomst<PlanOntvangen>> => {
        const weiger = async (weigering: Error): Promise<Uitkomst<PlanOntvangen>> => {
          await opslag.schrijfAudit(regel(wie, 'toevoegen geweigerd', 'melding', melding));
          return { weigering };
        };
        if (persoon === undefined) return weiger(new MeldingNietGevonden());
        const toets = toetsInhoud(inhoud);
        if (!toets.geldig) return weiger(new OngeldigeInvoer(toets.fout));

        const bewaard = await this.inhoudsopslag.bewaar(inwoner.gemeente, inhoud, toets.mediatype);
        const id = this.nieuwId();
        await opslag.voegDocumentToe({
          id,
          melding,
          soort: 'persoonlijk plan',
          herkomst: 'inwoner',
          // Geen vrije tekst van de inwoner nodig: wat het is, zegt de soort.
          onderwerp: 'persoonlijk plan',
          mediatype: toets.mediatype,
          grootte: bewaard.grootte,
          sha256: bewaard.sha256,
          objectsleutel: bewaard.sleutel,
          objectversie: bewaard.versie,
          toegevoegdDoor: persoon,
          toegevoegdOp: tijdstip,
        });
        await opslag.schrijfAudit(regel(wie, 'toevoegen', 'document', id));
        return { gelukt: { melding, document: id, ontvangenOp: tijdstip } };
      },
    );
    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }
}
