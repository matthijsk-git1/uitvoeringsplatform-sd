import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { actorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import type { PortaalLezer } from '../../wmo-melding/application/eigen-zaak-inzien.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import type { Beschikkingtransacties } from './beschikkingopslag.js';
import { StandVeranderd } from './dossier.js';

// R-025 Later alsnog instemmen met berichten via het portaal (docs/context/wmo-aanvraag/regels.md; ADR-0037, aanvulling "later
// alsnog instemmen"; B-007 art. 2:8). Wie aanvroeg zonder in te stemmen, kan dat [P] doen tot het besluit is vastgesteld: daarna ligt
// de brief al klaar. Na een intrekking (R-048) is er niets meer te berichten. De instemming hoort bij de persoon en geldt voor alle berichten van de Wmo, zoals die bij het melden en het
// aanvragen. Berichten van daarvoor komen niet alsnog in het portaal.
// Alleen de cliënt zelf, met het doel van het aanvragen; de andere weigeringen zijn 404 op de melding, of 409 op de aanvraag met
// de reden. Eerst de lock op de melding (ADR-0033): die neemt het vaststellen ook, dus de weg van het besluit staat niet half vast.

const DOEL: Doel = 'aanvraag doen';
const HANDELING = 'instemmen met het portaal';

export class AlsnogInstemmen {
  constructor(
    private readonly portaal: PortaalLezer,
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async stemIn(inwoner: Inwoner, melding: string): Promise<void> {
    const { gemeente } = inwoner;
    const tijdstip = this.nu();
    const persoon = await this.portaal.persoonMetBsn(gemeente, inwoner.bsn);
    const rollen = persoon === undefined ? [] : await this.portaal.rollenBij(gemeente, melding, persoon);
    const isCliënt =
      inwoner.rollen.includes('inwoner') && toetsDoel(inwoner.rollen, DOEL).toegestaan && rollen.includes('cliënt');
    const regel = (handeling: string, aanvraag?: string): AuditRegel => ({
      ...actorVanInwoner(inwoner, persoon),
      handeling,
      ...(aanvraag === undefined
        ? { objecttype: 'melding', objectId: melding }
        : { objecttype: 'aanvraag', objectId: aanvraag }),
      doel: DOEL,
    });

    const weigering = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag): Promise<Error | undefined> => {
          const vergrendeld = await opslag.vergrendelMelding(melding);
          const aanvraag = isCliënt && vergrendeld !== undefined ? await opslag.aanvraagBij(melding) : undefined;
          if (aanvraag === undefined || persoon === undefined) {
            await opslag.schrijfAudit(regel(`${HANDELING} geweigerd`));
            return new MeldingNietGevonden();
          }
          const reden = await redenTegen(aanvraag.id, persoon);
          if (reden !== undefined) {
            await opslag.schrijfAudit(regel(`${HANDELING} geweigerd`, aanvraag.id));
            return new StandVeranderd(reden);
          }
          await opslag.voegLatereInstemmingToe(persoon, tijdstip);
          await opslag.schrijfAudit(regel(HANDELING, aanvraag.id));
          return undefined;

          async function redenTegen(id: string, cliënt: string) {
            if ((await opslag.intrekking(id)) !== undefined) return 'ingetrokken';
            const einde = await opslag.eindeVan(melding);
            if (einde !== null) return einde.soort === 'gesloten' ? 'zaak gesloten' : 'doorgestuurd';
            // Eerst dit besluit: ligt het klaar voor de post, dan blijft dat zo, ook als de cliënt intussen bij een andere zaak instemde.
            if ((await opslag.vaststelling(id))?.kanaal === 'post') return 'al vastgesteld';
            return (await opslag.heeftInstemming(cliënt)) ? 'al ingestemd' : undefined;
          }
        }),
      auditInNieuweTransactie(this.transacties, gemeente, regel(`${HANDELING} bezet`)),
    );
    if (weigering !== undefined) throw weigering;
  }
}
