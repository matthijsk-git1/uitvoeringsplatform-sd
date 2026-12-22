import type { AuditRegel } from '../../audit/audittrail.js';
import { actorVanInwoner } from '../../wmo-melding/application/actor-van-inwoner.js';
import type { PortaalLezer } from '../../wmo-melding/application/eigen-zaak-inzien.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../wmo-melding/application/melding-bezet.js';
import type { Inwoner } from '../../wmo-melding/application/melding-indienen.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { aanvraagdatumUit } from '../domain/aanvraagdatum.js';
import { type Aangevraagd, alAangevraagd, legAanvraagVast, type Uitkomst } from './aanvraag-vastleggen.js';
import type { Aanvraagtransacties } from './aanvraagopslag.js';

// R-025 Aanvragen in het portaal (docs/context/wmo-aanvraag/regels.md; besluiten-briefing-e.md punt 1 en 2; ADR-0037).
// Alleen de cliënt zelf, met het doel `aanvraag doen` (grondslag B-001 art. 2.3.5 lid 1). De aanvraagdatum is de dag
// van bevestigen in Nederlandse tijd; het tijdstip wordt bewaard (B-007 art. 2:20).
// Met `instemmingPortaal: true` stemt de cliënt bij het aanvragen alsnog in met berichten via het portaal (besluit 9;
// B-007 art. 2:8): in dezelfde transactie, alleen als de aanvraag slaagt. De ontvangstbevestiging komt dan als bericht.
// Weigeren, elk met de auditregel `aanvragen geweigerd`: niet de cliënt of een onbekende melding `404` (op de
// melding); al een aanvraag `409` (op die aanvraag); een voorziening buiten de lijst of R-016 zegt nee `422` (op de
// melding). Even bezet: `aanvragen bezet` en 503 (ADR-0033). Eerst de lock op de melding, dan toetsen, dan schrijven.

const DOEL: Doel = 'aanvraag doen';
const HANDELING = 'aanvragen';

export class AanvraagDoen {
  constructor(
    private readonly portaal: PortaalLezer,
    private readonly transacties: Aanvraagtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  async aanvragen(
    inwoner: Inwoner,
    melding: string,
    invoer: { readonly voorziening?: string | undefined; readonly instemmingPortaal?: boolean | undefined },
  ): Promise<Aangevraagd> {
    const { gemeente } = inwoner;
    const tijdstip = this.nu();
    const persoon = await this.portaal.persoonMetBsn(gemeente, inwoner.bsn);
    const rollen = persoon === undefined ? [] : await this.portaal.rollenBij(gemeente, melding, persoon);
    const isCliënt =
      inwoner.rollen.includes('inwoner') && toetsDoel(inwoner.rollen, DOEL).toegestaan && rollen.includes('cliënt');
    const wie = actorVanInwoner(inwoner, persoon);
    const regel = (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
      ...wie,
      handeling,
      objecttype,
      objectId,
      doel: DOEL,
    });

    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag): Promise<Uitkomst> => {
          const vergrendeld = await opslag.vergrendelMelding(melding);
          const gevonden: Uitkomst =
            !isCliënt || persoon === undefined || vergrendeld === undefined
              ? { weigering: new MeldingNietGevonden() }
              : ((await alAangevraagd(opslag, melding)) ??
                (await legAanvraagVast(opslag, vergrendeld, {
                  id: `A-${this.nieuwId()}`,
                  voorziening: invoer.voorziening,
                  aanvraagdatum: aanvraagdatumUit(tijdstip),
                  weg: 'portaal',
                  ontvangenOp: tijdstip,
                  geregistreerdOp: null,
                  geregistreerdDoor: null,
                  cliënt: persoon,
                  instemmingPortaalOp: invoer.instemmingPortaal === true ? tijdstip : undefined,
                  bericht: { id: `B-${this.nieuwId()}`, toegankelijkOp: tijdstip },
                  audit: (objecttype, objectId) => regel(HANDELING, objecttype, objectId),
                })));
          if ('weigering' in gevonden) {
            // Vóór er een aanvraag is, staat de weigering op de melding; bij een tweede aanvraag op de eerste (GC-135).
            await opslag.schrijfAudit(
              gevonden.aanvraag === undefined
                ? regel(`${HANDELING} geweigerd`, 'melding', melding)
                : regel(`${HANDELING} geweigerd`, 'aanvraag', gevonden.aanvraag),
            );
          }
          return gevonden;
        }),
      auditInNieuweTransactie(this.transacties, gemeente, regel(`${HANDELING} bezet`, 'melding', melding)),
    );
    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }
}
