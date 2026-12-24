import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import { type Mediatype, toetsInhoud } from '../../documentinhoud/domain/inhoud.js';
import type { ActorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import { alsCliënt } from './correctie-vragen.js';
import type { Documentopslag, Documenttransacties } from './documentopslag.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { OngeldigeInvoer } from './melding-herverdelen.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from './melding-inzien.js';

// R-020 Persoonlijk plan (docs/context/wmo-melding/regels.md; R-VB3 en de besluiten voor de bouw in
// besluiten-briefing-b.md). De cliënt mag een persoonlijk plan indienen, met minstens zeven dagen
// gelegenheid (B-001 art. 2.3.2 lid 2), en het college betrekt het bij het onderzoek (lid 5) [F]. Eigen
// productregel [P] R-VB3: een plan wordt nooit geweigerd, ook niet na de zevende dag of na het verslag; de
// termijnen veranderen niet. Het plan is een document met soort `persoonlijk plan` en herkomst `inwoner`
// (besluiten-briefing-d.md punt 9; R-018). Het valt buiten het vrijgeven: het is van de inwoner zelf.
// Alleen de cliënt, met doel `persoonlijk plan indienen`. De volgorde is die van een document van de
// consulent (ADR-0033): eerst de toegang en de inhoud, zonder lock; dan de inhoud naar de objectopslag,
// buiten de transactie; dan de transactie: lock op de melding, opnieuw toetsen of de persoon nog de cliënt
// is, en het document met één auditregel `toevoegen` (ADR-0030). Zo staat er geen trage stap onder de lock.
// Weigeren: niet de cliënt `404`; geen PDF, JPEG of PNG, of groter dan 5 MB `422`; met een auditregel. Nooit
// om de datum (R-VB3). Is de persoon na de eerste toets geen cliënt meer, dan `404`; het object blijft los
// in de bucket, dat accepteert ADR-0030.

const DOEL: Doel = 'persoonlijk plan indienen';

export interface PlanOntvangen {
  readonly melding: string;
  readonly document: string;
  /** ISO-tijdstip van ontvangst. */
  readonly ontvangenOp: string;
}

type Uitkomst<T> = { readonly gelukt: T } | { readonly weigering: Error };

function uit<T>(uitkomst: Uitkomst<T>): T {
  if ('gelukt' in uitkomst) return uitkomst.gelukt;
  throw uitkomst.weigering;
}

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
    const { gemeente } = inwoner;
    const { persoon, wie } = await alsCliënt(this.portaal, inwoner, melding, DOEL);

    const weiger =
      (opslag: Documentopslag) =>
      async (weigering: Error): Promise<{ readonly weigering: Error }> => {
        await opslag.schrijfAudit(regel(wie, 'toevoegen geweigerd', 'melding', melding));
        return { weigering };
      };

    // 1. De toegang en de inhoud, zonder lock.
    const getoetst = uit(
      await this.transacties.binnen(
        gemeente,
        async (opslag): Promise<Uitkomst<{ persoon: string; mediatype: Mediatype }>> => {
          if (persoon === undefined) return weiger(opslag)(new MeldingNietGevonden());
          const toets = toetsInhoud(inhoud);
          if (!toets.geldig) return weiger(opslag)(new OngeldigeInvoer(toets.fout));
          return { gelukt: { persoon, mediatype: toets.mediatype } };
        },
      ),
    );

    // 2. De inhoud naar de objectopslag, buiten de transactie en dus buiten de lock (ADR-0033).
    const bewaard = await this.inhoudsopslag.bewaar(gemeente, inhoud, getoetst.mediatype);

    // 3. Lock op de melding, opnieuw toetsen of de persoon de cliënt is, en opslaan. Bij een lock_timeout een
    // auditregel in een nieuwe transactie (ADR-0033, aanvulling 2026-11-14).
    const bezet = auditInNieuweTransactie(
      this.transacties,
      gemeente,
      regel(wie, 'toevoegen bezet', 'melding', melding),
    );
    return uit(
      await metAuditBijBezet(
        () =>
          this.transacties.binnen(gemeente, async (opslag): Promise<Uitkomst<PlanOntvangen>> => {
            await opslag.vergrendelMelding(melding);
            if (!(await opslag.rollenBij(melding, getoetst.persoon)).includes('cliënt')) {
              return weiger(opslag)(new MeldingNietGevonden());
            }
            const id = this.nieuwId();
            await opslag.voegDocumentToe({
              id,
              melding,
              soort: 'persoonlijk plan',
              herkomst: 'inwoner',
              // Geen vrije tekst van de inwoner nodig: wat het is, zegt de soort.
              onderwerp: 'persoonlijk plan',
              mediatype: getoetst.mediatype,
              grootte: bewaard.grootte,
              sha256: bewaard.sha256,
              objectsleutel: bewaard.sleutel,
              objectversie: bewaard.versie,
              toegevoegdDoor: getoetst.persoon,
              toegevoegdOp: tijdstip,
            });
            await opslag.schrijfAudit(regel(wie, 'toevoegen', 'document', id));
            return { gelukt: { melding, document: id, ontvangenOp: tijdstip } };
          }),
        bezet,
      ),
    );
  }
}
